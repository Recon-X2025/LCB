/**
 * Retention Job - Scheduled jobs for data retention and purging
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { getPolicyEngine } from './PolicyEngine.js';
import { getAuditLogger } from '../audit/AuditLogger.js';
import { readdir, stat, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

export class RetentionJob {
  constructor() {
    this.storageManager = null;
    this.policyEngine = null;
    this.auditLogger = null;
    this.jobInterval = null;
  }

  /**
   * Initialize retention job
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    this.policyEngine = getPolicyEngine();
    await this.policyEngine.initialize();
    this.auditLogger = getAuditLogger();
    await this.auditLogger.initialize();

    console.log('✓ Retention job initialized');
  }

  /**
   * Run retention job (dry-run mode)
   */
  async runDryRun(resourceType = null) {
    const results = {
      timestamp: new Date().toISOString(),
      mode: 'dry-run',
      resourceType,
      itemsToPurge: [],
      totalItems: 0,
      itemsToKeep: 0,
      violations: []
    };

    const effectiveRules = this.policyEngine.getEffectiveRules();
    const retentionRules = effectiveRules.rules.filter(
      r => r.type === 'retention' && r.enabled
    );

    if (retentionRules.length === 0) {
      return results;
    }

    // Get all data items
    const items = await this.getDataItems(resourceType);

    for (const item of items) {
      const itemAge = item.createdAt || item.timestamp || item.updatedAt;
      if (!itemAge) continue;

      // Check against retention rules
      for (const rule of retentionRules) {
        if (resourceType && rule.resourceTypes && !rule.resourceTypes.includes(resourceType)) {
          continue;
        }

        const evaluation = this.policyEngine.evaluateRule(rule, {
          dataAge: itemAge,
          dataType: item.type || resourceType
        });

        if (evaluation.result === 'violation') {
          results.itemsToPurge.push({
            key: item.key || item.id,
            type: item.type || resourceType,
            age: Math.floor((Date.now() - new Date(itemAge).getTime()) / (1000 * 60 * 60 * 24)),
            rule: rule.name,
            reason: evaluation.reason
          });
          results.violations.push({
            item: item.key || item.id,
            rule: rule.name,
            reason: evaluation.reason
          });
        }
      }
    }

    results.totalItems = items.length;
    results.itemsToKeep = results.totalItems - results.itemsToPurge.length;

    return results;
  }

  /**
   * Execute retention job (purge data)
   */
  async execute(resourceType = null) {
    const dryRunResults = await this.runDryRun(resourceType);

    const results = {
      ...dryRunResults,
      mode: 'execute',
      purgedItems: [],
      errors: []
    };

    // Purge items
    for (const item of dryRunResults.itemsToPurge) {
      try {
        await this.purgeItem(item.key, item.type);
        results.purgedItems.push(item.key);

        // Log purge event
        await this.auditLogger.log({
          event: 'data-retention-purge',
          metadata: {
            key: item.key,
            type: item.type,
            rule: item.rule,
            reason: item.reason
          },
          success: true
        });
      } catch (err) {
        results.errors.push({
          key: item.key,
          error: err.message
        });

        await this.auditLogger.log({
          event: 'data-retention-purge',
          metadata: {
            key: item.key,
            type: item.type,
            rule: item.rule
          },
          success: false,
          error: err.message
        });
      }
    }

    return results;
  }

  /**
   * Get data items for retention check
   */
  async getDataItems(resourceType = null) {
    const items = [];

    // Get KV store items
    if (!resourceType || resourceType === 'kv') {
      try {
        const kvKeys = await this.storageManager.list('kv.');
        for (const key of kvKeys) {
          const value = await this.storageManager.get(key);
          if (value) {
            const metadata = await this.storageManager.get(`kv.metadata.${key}`) || {};
            items.push({
              key,
              type: 'kv',
              createdAt: metadata.createdAt || new Date().toISOString(),
              updatedAt: metadata.updatedAt || new Date().toISOString(),
              ...value
            });
          }
        }
      } catch (err) {
        console.warn('Failed to get KV items:', err.message);
      }
    }

    // Get audit log items
    if (!resourceType || resourceType === 'audit') {
      try {
        const auditKeys = await this.storageManager.list('audit:');
        for (const key of auditKeys) {
          const entry = await this.storageManager.get(key);
          if (entry) {
            items.push({
              key,
              type: 'audit',
              timestamp: entry.timestamp,
              createdAt: entry.timestamp,
              ...entry
            });
          }
        }
      } catch (err) {
        console.warn('Failed to get audit items:', err.message);
      }
    }

    // Get function versions
    if (!resourceType || resourceType === 'functions') {
      try {
        const functionsPath = './functions';
        if (existsSync(functionsPath)) {
          const functionDirs = await readdir(functionsPath, { withFileTypes: true });
          for (const dir of functionDirs) {
            if (dir.isDirectory()) {
              const functionId = dir.name;
              const { getFunctionVersioning } = await import('../compute/FunctionVersioning.js');
              const versioning = getFunctionVersioning(functionsPath);
              const versions = await versioning.listVersions(functionId);
              
              for (const version of versions) {
                items.push({
                  key: `${functionId}/v${version.version}`,
                  id: `${functionId}-v${version.version}`,
                  type: 'functions',
                  createdAt: version.createdAt,
                  ...version
                });
              }
            }
          }
        }
      } catch (err) {
        console.warn('Failed to get function items:', err.message);
      }
    }

    return items;
  }

  /**
   * Purge an item
   */
  async purgeItem(key, type) {
    switch (type) {
      case 'kv':
        await this.storageManager.delete(key);
        await this.storageManager.delete(`kv.metadata.${key}`);
        break;
      case 'audit':
        await this.storageManager.delete(key);
        break;
      case 'functions':
        // Function version deletion would be handled by FunctionVersioning
        console.log(`Would purge function version: ${key}`);
        break;
      default:
        await this.storageManager.delete(key);
    }
  }

  /**
   * Schedule retention job
   */
  schedule(intervalMs = 24 * 60 * 60 * 1000) { // Default: daily
    if (this.jobInterval) {
      clearInterval(this.jobInterval);
    }

    this.jobInterval = setInterval(async () => {
      try {
        console.log('Running scheduled retention job...');
        const results = await this.execute();
        console.log(`Retention job completed: ${results.purgedItems.length} items purged`);
      } catch (err) {
        console.error('Retention job failed:', err);
      }
    }, intervalMs);

    console.log(`✓ Retention job scheduled (interval: ${intervalMs}ms)`);
  }

  /**
   * Stop scheduled job
   */
  stop() {
    if (this.jobInterval) {
      clearInterval(this.jobInterval);
      this.jobInterval = null;
    }
  }
}

// Singleton instance
let retentionJobInstance = null;

/**
 * Get retention job instance
 */
export function getRetentionJob() {
  if (!retentionJobInstance) {
    retentionJobInstance = new RetentionJob();
  }
  return retentionJobInstance;
}

