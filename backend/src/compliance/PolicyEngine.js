/**
 * Policy Engine - Rules engine for compliance and data governance
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { getAuditLogger } from '../audit/AuditLogger.js';
import { getComplianceProfiles } from './ComplianceProfiles.js';

export class PolicyEngine {
  constructor() {
    this.storageManager = null;
    this.auditLogger = null;
    this.currentProfile = null;
    this.rules = [];
    this.initialized = false;
    this.enforcementHooks = {
      storage: [],
      logging: [],
      access: []
    };
  }

  /**
   * Initialize policy engine
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    this.auditLogger = getAuditLogger();
    await this.auditLogger.initialize();

    // Load current profile from storage
    const savedProfile = await this.storageManager.get('compliance:currentProfile');
    if (savedProfile) {
      this.currentProfile = savedProfile;
      await this.loadProfileRules(savedProfile);
    } else {
      // Default to 'default' profile
      this.currentProfile = 'default';
      await this.loadProfileRules('default');
    }

    this.initialized = true;
    console.log('✓ Policy engine initialized with profile:', this.currentProfile);
  }

  /**
   * Load rules for a compliance profile
   */
  async loadProfileRules(profileName) {
    const profiles = getComplianceProfiles();
    const profile = profiles.getProfile(profileName);

    if (!profile) {
      throw new Error(`Compliance profile '${profileName}' not found`);
    }

    this.rules = profile.rules || [];
    this.currentProfile = profileName;

    // Save current profile
    await this.storageManager.put('compliance:currentProfile', profileName);

    return this.rules;
  }

  /**
   * Get current profile
   */
  getCurrentProfile() {
    return this.currentProfile;
  }

  /**
   * Get effective rules
   */
  getEffectiveRules() {
    const profiles = getComplianceProfiles();
    const profile = profiles.getProfile(this.currentProfile);

    return {
      profile: this.currentProfile,
      rules: this.rules,
      profileDefinition: profile
    };
  }

  /**
   * Evaluate a rule
   */
  evaluateRule(rule, context = {}) {
    if (!rule.enabled) {
      return { result: 'skipped', reason: 'Rule disabled' };
    }

    try {
      switch (rule.type) {
        case 'retention':
          return this.evaluateRetentionRule(rule, context);
        case 'encryption':
          return this.evaluateEncryptionRule(rule, context);
        case 'access':
          return this.evaluateAccessRule(rule, context);
        case 'logging':
          return this.evaluateLoggingRule(rule, context);
        default:
          return { result: 'error', reason: `Unknown rule type: ${rule.type}` };
      }
    } catch (err) {
      return { result: 'error', reason: err.message };
    }
  }

  /**
   * Evaluate retention rule
   */
  evaluateRetentionRule(rule, context) {
    const { dataAge, dataType } = context;
    const retentionDays = rule.retentionDays || 365;

    if (!dataAge) {
      return { result: 'error', reason: 'dataAge required for retention rule' };
    }

    const ageInDays = Math.floor((Date.now() - new Date(dataAge).getTime()) / (1000 * 60 * 60 * 24));

    if (ageInDays > retentionDays) {
      return {
        result: 'violation',
        reason: `Data age (${ageInDays} days) exceeds retention period (${retentionDays} days)`,
        action: 'purge'
      };
    }

    return { result: 'compliant' };
  }

  /**
   * Evaluate encryption rule
   */
  evaluateEncryptionRule(rule, context) {
    const { isEncrypted, dataType } = context;
    const requireEncryption = rule.requireEncryption !== false;

    if (requireEncryption && !isEncrypted) {
      return {
        result: 'violation',
        reason: `Encryption required for ${dataType || 'data'} but data is not encrypted`,
        action: 'encrypt'
      };
    }

    return { result: 'compliant' };
  }

  /**
   * Evaluate access rule
   */
  evaluateAccessRule(rule, context) {
    const { userId, resource, action } = context;
    const allowedRoles = rule.allowedRoles || [];
    const deniedRoles = rule.deniedRoles || [];

    // Check if user role is denied
    if (context.userRole && deniedRoles.includes(context.userRole)) {
      return {
        result: 'violation',
        reason: `Role ${context.userRole} is denied access to ${resource}`,
        action: 'deny'
      };
    }

    // Check if user role is allowed
    if (context.userRole && allowedRoles.length > 0 && !allowedRoles.includes(context.userRole)) {
      return {
        result: 'violation',
        reason: `Role ${context.userRole} is not in allowed roles: ${allowedRoles.join(', ')}`,
        action: 'deny'
      };
    }

    return { result: 'compliant' };
  }

  /**
   * Evaluate logging rule
   */
  evaluateLoggingRule(rule, context) {
    const { event, logLevel } = context;
    const requiredLevel = rule.logLevel || 'info';
    const requiredEvents = rule.requiredEvents || [];

    const levelOrder = { 'debug': 0, 'info': 1, 'warn': 2, 'error': 3 };
    const currentLevel = levelOrder[logLevel] || 1;
    const requiredLevelNum = levelOrder[requiredLevel] || 1;

    if (currentLevel < requiredLevelNum) {
      return {
        result: 'violation',
        reason: `Log level ${logLevel} is below required level ${requiredLevel}`,
        action: 'upgrade-logging'
      };
    }

    if (requiredEvents.length > 0 && event && !requiredEvents.includes(event)) {
      return {
        result: 'warning',
        reason: `Event ${event} should be logged but is not in required events list`
      };
    }

    return { result: 'compliant' };
  }

  /**
   * Enforce rule
   */
  async enforceRule(rule, context) {
    const evaluation = this.evaluateRule(rule, context);

    if (evaluation.result === 'violation') {
      // Execute enforcement hooks
      for (const hook of this.enforcementHooks[rule.category || 'storage']) {
        try {
          await hook(rule, context, evaluation);
        } catch (err) {
          console.error(`Enforcement hook failed:`, err);
        }
      }

      // Log violation
      await this.auditLogger.log({
        event: 'policy-violation',
        userId: context.userId || null,
        metadata: {
          rule: rule.name,
          ruleType: rule.type,
          reason: evaluation.reason,
          action: evaluation.action
        },
        success: false
      });
    }

    return evaluation;
  }

  /**
   * Register enforcement hook
   */
  registerHook(category, hook) {
    if (!this.enforcementHooks[category]) {
      this.enforcementHooks[category] = [];
    }
    this.enforcementHooks[category].push(hook);
  }

  /**
   * Check compliance for a resource
   */
  async checkCompliance(resourceType, context) {
    const results = [];

    for (const rule of this.rules) {
      if (rule.resourceTypes && !rule.resourceTypes.includes(resourceType)) {
        continue;
      }

      const evaluation = await this.enforceRule(rule, {
        ...context,
        resourceType
      });

      results.push({
        rule: rule.name,
        type: rule.type,
        result: evaluation.result,
        reason: evaluation.reason,
        action: evaluation.action
      });
    }

    return {
      resourceType,
      compliant: results.every(r => r.result === 'compliant' || r.result === 'skipped'),
      results
    };
  }

  /**
   * Get compliance report data
   */
  async getComplianceReport() {
    const profiles = getComplianceProfiles();
    const profile = profiles.getProfile(this.currentProfile);

    const report = {
      timestamp: new Date().toISOString(),
      profile: this.currentProfile,
      profileDefinition: profile,
      rules: this.rules,
      ruleCount: this.rules.length,
      enabledRules: this.rules.filter(r => r.enabled).length,
      disabledRules: this.rules.filter(r => !r.enabled).length
    };

    return report;
  }
}

// Singleton instance
let policyEngineInstance = null;

/**
 * Get policy engine instance
 */
export function getPolicyEngine() {
  if (!policyEngineInstance) {
    policyEngineInstance = new PolicyEngine();
  }
  return policyEngineInstance;
}

