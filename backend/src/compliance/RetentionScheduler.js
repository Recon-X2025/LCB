/**
 * Retention Scheduler
 * Schedules and executes data retention policies
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getPolicyEngine } from './PolicyEngine.js';
import { getAuditLogger } from '../audit/AuditLogger.js';

/**
 * Retention Scheduler
 * Manages data retention policies and scheduled purges
 */
export class RetentionScheduler extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.policyEngine = null;
    this.auditLogger = null;
    this.scheduleInterval = config.scheduleInterval || 3600000; // 1 hour
    this.scheduleTimer = null;
    this.isRunning = false;
    this.retentionJobs = new Map(); // jobId -> job
  }
  
  /**
   * Initialize retention scheduler
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    this.policyEngine = getPolicyEngine();
    await this.policyEngine.initialize();
    
    this.auditLogger = getAuditLogger();
    await this.auditLogger.initialize();
    
    // Load retention jobs
    await this.loadRetentionJobs();
    
    console.log('✓ Retention scheduler initialized');
  }
  
  /**
   * Start scheduler
   */
  async start() {
    if (this.isRunning) {
      return;
    }
    
    this.isRunning = true;
    this.scheduleTimer = setInterval(() => {
      this.runRetentionJobs().catch(err => {
        console.error('Retention job error:', err);
      });
    }, this.scheduleInterval);
    
    // Run initial check
    await this.runRetentionJobs();
    
    console.log('✓ Retention scheduler started');
  }
  
  /**
   * Stop scheduler
   */
  async stop() {
    if (!this.isRunning) {
      return;
    }
    
    this.isRunning = false;
    if (this.scheduleTimer) {
      clearInterval(this.scheduleTimer);
      this.scheduleTimer = null;
    }
    
    console.log('✓ Retention scheduler stopped');
  }
  
  /**
   * Load retention jobs from storage
   */
  async loadRetentionJobs() {
    try {
      const jobKeys = await this.storageManager.list('retention-job:');
      for (const key of jobKeys) {
        const job = await this.storageManager.get(key);
        if (job) {
          this.retentionJobs.set(job.id, job);
        }
      }
    } catch (err) {
      console.warn('Failed to load retention jobs:', err.message);
    }
  }
  
  /**
   * Save retention job
   */
  async saveRetentionJob(job) {
    await this.storageManager.put(`retention-job:${job.id}`, job);
  }
  
  /**
   * Create retention policy
   */
  async createRetentionPolicy(policySpec) {
    const {
      name,
      resourceType,
      retentionDays,
      schedule,
      enabled = true,
      metadata = {}
    } = policySpec;
    
    if (!name || !resourceType || !retentionDays) {
      throw new Error('Name, resourceType, and retentionDays are required');
    }
    
    const policy = {
      id: `retention-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name,
      resourceType,
      retentionDays,
      schedule: schedule || { type: 'daily', time: '02:00' },
      enabled,
      metadata,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastRun: null,
      nextRun: this.calculateNextRun(schedule || { type: 'daily', time: '02:00' })
    };
    
    this.retentionJobs.set(policy.id, policy);
    await this.saveRetentionJob(policy);
    
    this.emit('policy:created', policy);
    
    return policy;
  }
  
  /**
   * Get retention policy
   */
  async getRetentionPolicy(policyId) {
    return this.retentionJobs.get(policyId) || null;
  }
  
  /**
   * List retention policies
   */
  async listRetentionPolicies(filters = {}) {
    let policies = Array.from(this.retentionJobs.values());
    
    if (filters.resourceType) {
      policies = policies.filter(p => p.resourceType === filters.resourceType);
    }
    
    if (filters.enabled !== undefined) {
      policies = policies.filter(p => p.enabled === filters.enabled);
    }
    
    return policies;
  }
  
  /**
   * Update retention policy
   */
  async updateRetentionPolicy(policyId, updates) {
    const policy = this.retentionJobs.get(policyId);
    if (!policy) {
      throw new Error(`Retention policy ${policyId} not found`);
    }
    
    Object.assign(policy, updates, {
      updatedAt: new Date().toISOString()
    });
    
    if (updates.schedule) {
      policy.nextRun = this.calculateNextRun(updates.schedule);
    }
    
    await this.saveRetentionJob(policy);
    this.emit('policy:updated', policy);
    
    return policy;
  }
  
  /**
   * Delete retention policy
   */
  async deleteRetentionPolicy(policyId) {
    const policy = this.retentionJobs.get(policyId);
    if (!policy) {
      throw new Error(`Retention policy ${policyId} not found`);
    }
    
    this.retentionJobs.delete(policyId);
    await this.storageManager.delete(`retention-job:${policyId}`);
    
    this.emit('policy:deleted', policy);
    
    return policy;
  }
  
  /**
   * Run retention jobs
   */
  async runRetentionJobs() {
    if (!this.isRunning) {
      return;
    }
    
    const now = new Date();
    const policies = Array.from(this.retentionJobs.values())
      .filter(p => p.enabled && this.shouldRun(p, now));
    
    for (const policy of policies) {
      await this.executeRetentionPolicy(policy);
    }
  }
  
  /**
   * Check if policy should run
   */
  shouldRun(policy, now) {
    if (!policy.nextRun) {
      return false;
    }
    
    const nextRun = new Date(policy.nextRun);
    return now >= nextRun;
  }
  
  /**
   * Calculate next run time
   */
  calculateNextRun(schedule) {
    const now = new Date();
    const next = new Date(now);
    
    if (schedule.type === 'daily') {
      const [hours, minutes] = (schedule.time || '02:00').split(':').map(Number);
      next.setHours(hours, minutes, 0, 0);
      
      if (next <= now) {
        next.setDate(next.getDate() + 1);
      }
    } else if (schedule.type === 'weekly') {
      const dayOfWeek = schedule.dayOfWeek || 0; // Sunday
      const [hours, minutes] = (schedule.time || '02:00').split(':').map(Number);
      
      const daysUntilNext = (dayOfWeek - now.getDay() + 7) % 7 || 7;
      next.setDate(now.getDate() + daysUntilNext);
      next.setHours(hours, minutes, 0, 0);
    } else if (schedule.type === 'hourly') {
      next.setHours(now.getHours() + 1, 0, 0, 0);
    }
    
    return next.toISOString();
  }
  
  /**
   * Execute retention policy
   */
  async executeRetentionPolicy(policy) {
    const startTime = Date.now();
    
    try {
      // Get items to purge
      const itemsToPurge = await this.findItemsToPurge(policy);
      
      if (itemsToPurge.length === 0) {
        // No items to purge, just update next run
        await this.updateRetentionPolicy(policy.id, {
          lastRun: new Date().toISOString(),
          nextRun: this.calculateNextRun(policy.schedule)
        });
        return { purged: 0, items: [] };
      }
      
      // Purge items
      const purgeResults = await this.purgeItems(policy, itemsToPurge);
      
      // Update policy
      await this.updateRetentionPolicy(policy.id, {
        lastRun: new Date().toISOString(),
        nextRun: this.calculateNextRun(policy.schedule)
      });
      
      // Log audit entry
      await this.auditLogger.log({
        event: 'retention-policy-executed',
        userId: 'system',
        metadata: {
          policyId: policy.id,
          policyName: policy.name,
          resourceType: policy.resourceType,
          itemsPurged: purgeResults.purged,
          executionTime: Date.now() - startTime
        },
        success: true
      });
      
      this.emit('policy:executed', { policy, results: purgeResults });
      
      return purgeResults;
    } catch (err) {
      // Log error
      await this.auditLogger.log({
        event: 'retention-policy-error',
        userId: 'system',
        metadata: {
          policyId: policy.id,
          policyName: policy.name,
          error: err.message
        },
        success: false
      });
      
      this.emit('policy:error', { policy, error: err });
      
      throw err;
    }
  }
  
  /**
   * Find items to purge based on policy
   */
  async findItemsToPurge(policy) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - policy.retentionDays);
    
    const items = [];
    
    // Get all items of the resource type
    const keys = await this.storageManager.list(`${policy.resourceType}:`);
    
    for (const key of keys) {
      const item = await this.storageManager.get(key);
      if (item) {
        const itemDate = this.getItemDate(item);
        if (itemDate && itemDate < cutoffDate) {
          items.push({
            key,
            item,
            age: Math.floor((Date.now() - itemDate.getTime()) / (1000 * 60 * 60 * 24))
          });
        }
      }
    }
    
    return items;
  }
  
  /**
   * Get item date (createdAt, updatedAt, or timestamp)
   */
  getItemDate(item) {
    if (item.createdAt) {
      return new Date(item.createdAt);
    }
    if (item.updatedAt) {
      return new Date(item.updatedAt);
    }
    if (item.timestamp) {
      return new Date(item.timestamp);
    }
    return null;
  }
  
  /**
   * Purge items
   */
  async purgeItems(policy, items) {
    const purged = [];
    const failed = [];
    
    for (const { key, item } of items) {
      try {
        await this.storageManager.delete(key);
        purged.push({ key, item });
      } catch (err) {
        failed.push({ key, error: err.message });
      }
    }
    
    return {
      purged: purged.length,
      failed: failed.length,
      items: purged,
      errors: failed
    };
  }
  
  /**
   * Run retention policy manually
   */
  async runPolicy(policyId, dryRun = false) {
    const policy = this.retentionJobs.get(policyId);
    if (!policy) {
      throw new Error(`Retention policy ${policyId} not found`);
    }
    
    if (dryRun) {
      const itemsToPurge = await this.findItemsToPurge(policy);
      return {
        dryRun: true,
        itemsToPurge: itemsToPurge.length,
        items: itemsToPurge.map(({ key, age }) => ({ key, age }))
      };
    }
    
    return await this.executeRetentionPolicy(policy);
  }
}

// Singleton instance
let schedulerInstance = null;

export function getRetentionScheduler(config = {}) {
  if (!schedulerInstance) {
    schedulerInstance = new RetentionScheduler(config);
  }
  return schedulerInstance;
}

