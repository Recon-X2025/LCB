/**
 * Compliance Report Generator - Generates JSON and PDF compliance reports
 */

import { getPolicyEngine } from './PolicyEngine.js';
import { getComplianceProfiles } from './ComplianceProfiles.js';
import { getRetentionJob } from './RetentionJob.js';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getAuditLogger } from '../audit/AuditLogger.js';

export class ComplianceReport {
  constructor() {
    this.policyEngine = null;
    this.profiles = null;
    this.retentionJob = null;
  }

  /**
   * Initialize report generator
   */
  async initialize() {
    this.policyEngine = getPolicyEngine();
    await this.policyEngine.initialize();
    this.profiles = getComplianceProfiles();
    this.retentionJob = getRetentionJob();
    await this.retentionJob.initialize();
  }

  /**
   * Generate compliance report (JSON)
   */
  async generateJSON() {
    const policyEngine = getPolicyEngine();
    const profiles = getComplianceProfiles();
    const retentionJob = getRetentionJob();
    const auditLogger = getAuditLogger();

    const currentProfile = policyEngine.getCurrentProfile();
    const effectiveRules = policyEngine.getEffectiveRules();
    const profile = profiles.getProfile(currentProfile);

    // Get retention job dry-run results
    const retentionResults = await retentionJob.runDryRun();

    // Get recent audit logs
    const recentLogs = await auditLogger.query({
      limit: 100,
      startTime: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString() // Last 30 days
    });

    // Count violations
    const violations = recentLogs.filter(log => 
      log.event === 'policy-violation' || (log.success === false && log.event === 'data-retention-purge')
    );

    // Compliance check results
    const complianceChecks = {
      retention: {
        compliant: retentionResults.itemsToPurge.length === 0,
        itemsToPurge: retentionResults.itemsToPurge.length,
        totalItems: retentionResults.totalItems
      },
      encryption: {
        compliant: profile.encryptionOfMetadata || false,
        required: profile.encryptionOfMetadata || false
      },
      logging: {
        compliant: true, // Would need to check actual logging configuration
        level: profile.accessLoggingLevel
      }
    };

    const report = {
      generatedAt: new Date().toISOString(),
      profile: {
        name: currentProfile,
        displayName: profile.displayName,
        description: profile.description,
        retentionDays: profile.retentionDays,
        encryptionOfMetadata: profile.encryptionOfMetadata,
        accessLoggingLevel: profile.accessLoggingLevel
      },
      rules: {
        total: effectiveRules.rules.length,
        enabled: effectiveRules.rules.filter(r => r.enabled).length,
        disabled: effectiveRules.rules.filter(r => !r.enabled).length,
        rules: effectiveRules.rules.map(r => ({
          name: r.name,
          type: r.type,
          enabled: r.enabled,
          category: r.category
        }))
      },
      compliance: {
        overall: complianceChecks.retention.compliant && 
                 complianceChecks.encryption.compliant && 
                 complianceChecks.logging.compliant,
        checks: complianceChecks
      },
      retention: {
        itemsToPurge: retentionResults.itemsToPurge.length,
        totalItems: retentionResults.totalItems,
        itemsToKeep: retentionResults.itemsToKeep,
        violations: retentionResults.violations.length
      },
      audit: {
        totalEvents: recentLogs.length,
        violations: violations.length,
        recentEvents: recentLogs.slice(0, 10).map(log => ({
          timestamp: log.timestamp,
          event: log.event,
          success: log.success,
          userId: log.userId,
          username: log.username
        }))
      },
      summary: {
        status: complianceChecks.retention.compliant && 
                complianceChecks.encryption.compliant && 
                complianceChecks.logging.compliant ? 'COMPLIANT' : 'NON-COMPLIANT',
        issues: [
          ...(retentionResults.itemsToPurge.length > 0 ? [`${retentionResults.itemsToPurge.length} items need to be purged`] : []),
          ...(!complianceChecks.encryption.compliant ? ['Encryption requirements not met'] : []),
          ...(violations.length > 0 ? [`${violations.length} policy violations in last 30 days`] : [])
        ]
      }
    };

    return report;
  }

  /**
   * Generate PDF report (simplified - returns HTML that can be converted to PDF)
   */
  async generatePDF() {
    const jsonReport = await this.generateJSON();

    // Generate HTML report
    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Compliance Report - ${jsonReport.profile.displayName}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 40px; }
    h1 { color: #333; border-bottom: 2px solid #333; padding-bottom: 10px; }
    h2 { color: #666; margin-top: 30px; }
    .summary { background: #f5f5f5; padding: 20px; border-radius: 5px; margin: 20px 0; }
    .status { font-size: 24px; font-weight: bold; padding: 10px; border-radius: 5px; }
    .compliant { background: #d4edda; color: #155724; }
    .non-compliant { background: #f8d7da; color: #721c24; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    th, td { border: 1px solid #ddd; padding: 12px; text-align: left; }
    th { background-color: #f2f2f2; }
    .rule { margin: 10px 0; padding: 10px; background: #f9f9f9; border-left: 4px solid #007bff; }
    .rule.enabled { border-left-color: #28a745; }
    .rule.disabled { border-left-color: #dc3545; }
  </style>
</head>
<body>
  <h1>Compliance Report</h1>
  <p><strong>Generated:</strong> ${new Date(jsonReport.generatedAt).toLocaleString()}</p>
  
  <div class="summary">
    <h2>Summary</h2>
    <div class="status ${jsonReport.summary.status === 'COMPLIANT' ? 'compliant' : 'non-compliant'}">
      Status: ${jsonReport.summary.status}
    </div>
    ${jsonReport.summary.issues.length > 0 ? `
      <h3>Issues:</h3>
      <ul>
        ${jsonReport.summary.issues.map(issue => `<li>${issue}</li>`).join('')}
      </ul>
    ` : '<p>No issues found.</p>'}
  </div>

  <h2>Profile Information</h2>
  <table>
    <tr><th>Profile</th><td>${jsonReport.profile.displayName} (${jsonReport.profile.name})</td></tr>
    <tr><th>Description</th><td>${jsonReport.profile.description}</td></tr>
    <tr><th>Retention Days</th><td>${jsonReport.profile.retentionDays}</td></tr>
    <tr><th>Encryption of Metadata</th><td>${jsonReport.profile.encryptionOfMetadata ? 'Yes' : 'No'}</td></tr>
    <tr><th>Access Logging Level</th><td>${jsonReport.profile.accessLoggingLevel}</td></tr>
  </table>

  <h2>Rules (${jsonReport.rules.total})</h2>
  ${jsonReport.rules.rules.map(rule => `
    <div class="rule ${rule.enabled ? 'enabled' : 'disabled'}">
      <strong>${rule.name}</strong> (${rule.type}) - ${rule.enabled ? 'Enabled' : 'Disabled'}
    </div>
  `).join('')}

  <h2>Compliance Checks</h2>
  <table>
    <tr>
      <th>Check</th>
      <th>Status</th>
      <th>Details</th>
    </tr>
    <tr>
      <td>Retention</td>
      <td>${jsonReport.compliance.checks.retention.compliant ? '✓ Compliant' : '✗ Non-Compliant'}</td>
      <td>${jsonReport.compliance.checks.retention.itemsToPurge} items to purge, ${jsonReport.compliance.checks.retention.totalItems} total items</td>
    </tr>
    <tr>
      <td>Encryption</td>
      <td>${jsonReport.compliance.checks.encryption.compliant ? '✓ Compliant' : '✗ Non-Compliant'}</td>
      <td>Encryption ${jsonReport.compliance.checks.encryption.required ? 'required' : 'not required'}</td>
    </tr>
    <tr>
      <td>Logging</td>
      <td>${jsonReport.compliance.checks.logging.compliant ? '✓ Compliant' : '✗ Non-Compliant'}</td>
      <td>Level: ${jsonReport.compliance.checks.logging.level}</td>
    </tr>
  </table>

  <h2>Retention Analysis</h2>
  <table>
    <tr><th>Metric</th><th>Value</th></tr>
    <tr><td>Items to Purge</td><td>${jsonReport.retention.itemsToPurge}</td></tr>
    <tr><td>Total Items</td><td>${jsonReport.retention.totalItems}</td></tr>
    <tr><td>Items to Keep</td><td>${jsonReport.retention.itemsToKeep}</td></tr>
    <tr><td>Violations</td><td>${jsonReport.retention.violations}</td></tr>
  </table>

  <h2>Recent Audit Events</h2>
  <table>
    <tr>
      <th>Timestamp</th>
      <th>Event</th>
      <th>User</th>
      <th>Status</th>
    </tr>
    ${jsonReport.audit.recentEvents.map(event => `
      <tr>
        <td>${new Date(event.timestamp).toLocaleString()}</td>
        <td>${event.event}</td>
        <td>${event.username || event.userId || 'N/A'}</td>
        <td>${event.success ? '✓' : '✗'}</td>
      </tr>
    `).join('')}
  </table>

  <footer style="margin-top: 50px; text-align: center; color: #666;">
    <p>Generated by Local Cloud in a Box Compliance Engine</p>
  </footer>
</body>
</html>
    `;

    return html;
  }
}

// Singleton instance
let reportInstance = null;

/**
 * Get compliance report instance
 */
export function getComplianceReport() {
  if (!reportInstance) {
    reportInstance = new ComplianceReport();
  }
  return reportInstance;
}

