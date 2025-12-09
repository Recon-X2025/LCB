/**
 * Rotation Scheduler - Rotates secrets per policy and keeps history
 */

import { getSecretsService } from './SecretsService.js';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getAuditLogger } from '../audit/AuditLogger.js';
import crypto from 'crypto';
import { EventEmitter } from 'events';

export class RotationScheduler extends EventEmitter {
  constructor() {
    super();
    this.secretsService = null;
    this.storageManager = null;
    this.auditLogger = null;
    this.rotationInterval = null;
    this.rotationHistory = new Map(); // secretId -> history
  }

  /**
   * Initialize rotation scheduler
   */
  async initialize() {
    this.secretsService = getSecretsService();
    await this.secretsService.initialize();

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    this.auditLogger = getAuditLogger();
    await this.auditLogger.initialize();

    // Load rotation history
    await this.loadRotationHistory();

    console.log('✓ Rotation scheduler initialized');
  }

  /**
   * Load rotation history from storage
   */
  async loadRotationHistory() {
    try {
      const history = await this.storageManager.get('secrets:rotation:history') || {};
      this.rotationHistory = new Map(Object.entries(history));
    } catch (err) {
      console.warn('Failed to load rotation history:', err.message);
      this.rotationHistory = new Map();
    }
  }

  /**
   * Save rotation history to storage
   */
  async saveRotationHistory() {
    const history = Object.fromEntries(this.rotationHistory);
    await this.storageManager.put('secrets:rotation:history', history);
  }

  /**
   * Start rotation scheduler
   */
  start(intervalMs = 60000) { // Default: check every minute
    if (this.rotationInterval) {
      clearInterval(this.rotationInterval);
    }

    this.rotationInterval = setInterval(async () => {
      await this.checkAndRotate();
    }, intervalMs);

    console.log(`✓ Rotation scheduler started (interval: ${intervalMs}ms)`);
  }

  /**
   * Stop rotation scheduler
   */
  stop() {
    if (this.rotationInterval) {
      clearInterval(this.rotationInterval);
      this.rotationInterval = null;
    }
  }

  /**
   * Check and rotate secrets based on policies
   */
  async checkAndRotate() {
    try {
      // Get all secrets (we'll need to iterate through tenants)
      const tenants = ['default']; // In production, get from tenant service
      
      for (const tenant of tenants) {
        const secrets = await this.secretsService.listSecrets(tenant);
        
        for (const secret of secrets) {
          if (secret.rotationPolicy) {
            await this.checkSecretRotation(secret, tenant);
          }
        }
      }
    } catch (err) {
      console.error('Error in rotation check:', err);
      this.emit('error', err);
    }
  }

  /**
   * Check if a secret needs rotation
   */
  async checkSecretRotation(secret, tenant) {
    const policy = secret.rotationPolicy;
    if (!policy || !policy.enabled) {
      return;
    }

    const secretId = secret.id;
    const lastRotation = this.rotationHistory.get(secretId)?.lastRotation || secret.createdAt;
    const lastRotationTime = new Date(lastRotation).getTime();
    const now = Date.now();
    const timeSinceRotation = now - lastRotationTime;

    let shouldRotate = false;
    let reason = '';

    // Check rotation interval
    if (policy.interval) {
      const intervalMs = this.parseInterval(policy.interval);
      if (timeSinceRotation >= intervalMs) {
        shouldRotate = true;
        reason = `Interval: ${policy.interval}`;
      }
    }

    // Check schedule (cron-like)
    if (policy.schedule && !shouldRotate) {
      if (this.matchesSchedule(policy.schedule)) {
        shouldRotate = true;
        reason = `Schedule: ${policy.schedule}`;
      }
    }

    if (shouldRotate) {
      await this.rotateSecret(secret.key, tenant, reason);
    }
  }

  /**
   * Rotate a secret
   */
  async rotateSecret(key, tenant, reason = 'Manual rotation') {
    try {
      // Get current secret
      const currentSecret = await this.secretsService.getSecret(key, tenant);
      
      // Generate new value
      const newValue = this.generateSecretValue(currentSecret);

      // Update secret (creates new version)
      const updated = await this.secretsService.updateSecret(key, newValue, {
        tenant,
        userId: 'system'
      });

      // Record rotation history
      const history = this.rotationHistory.get(currentSecret.id) || {
        rotations: []
      };
      
      history.lastRotation = new Date().toISOString();
      history.rotations.push({
        version: updated.version,
        rotatedAt: new Date().toISOString(),
        reason,
        rotatedBy: 'system'
      });

      // Keep only last N rotations
      if (history.rotations.length > 10) {
        history.rotations = history.rotations.slice(-10);
      }

      this.rotationHistory.set(currentSecret.id, history);
      await this.saveRotationHistory();

      // Audit log
      await this.auditLogger.log({
        event: 'secret-rotated',
        userId: 'system',
        metadata: {
          secretId: currentSecret.id,
          key,
          tenant,
          oldVersion: currentSecret.version,
          newVersion: updated.version,
          reason
        },
        success: true
      });

      // Emit event
      this.emit('secret-rotated', {
        key,
        tenant,
        oldVersion: currentSecret.version,
        newVersion: updated.version,
        reason
      });

      return updated;
    } catch (err) {
      console.error(`Error rotating secret ${key}:`, err);
      this.emit('rotation-error', { key, tenant, error: err });
      throw err;
    }
  }

  /**
   * Generate new secret value
   */
  generateSecretValue(currentSecret) {
    // Default: generate random string
    // Can be customized based on secret type or policy
    const length = 32;
    return crypto.randomBytes(length).toString('base64');
  }

  /**
   * Parse interval string (e.g., "30d", "1h", "7d")
   */
  parseInterval(interval) {
    const match = interval.match(/^(\d+)([smhd])$/);
    if (!match) {
      throw new Error(`Invalid interval format: ${interval}`);
    }

    const value = parseInt(match[1]);
    const unit = match[2];

    const multipliers = {
      s: 1000,
      m: 60 * 1000,
      h: 60 * 60 * 1000,
      d: 24 * 60 * 60 * 1000
    };

    return value * multipliers[unit];
  }

  /**
   * Check if current time matches schedule (simplified cron)
   */
  matchesSchedule(schedule) {
    // Simplified schedule matching
    // Format: "HH:MM" or "*/N" (every N minutes)
    const now = new Date();
    
    if (schedule.includes(':')) {
      // Time-based: "HH:MM"
      const [hours, minutes] = schedule.split(':').map(Number);
      return now.getHours() === hours && now.getMinutes() === minutes;
    } else if (schedule.startsWith('*/')) {
      // Interval-based: "*/N" (every N minutes)
      const interval = parseInt(schedule.substring(2));
      return now.getMinutes() % interval === 0;
    }

    return false;
  }

  /**
   * Get rotation history for a secret
   */
  getRotationHistory(secretId) {
    return this.rotationHistory.get(secretId) || {
      rotations: [],
      lastRotation: null
    };
  }

  /**
   * Get all rotation history
   */
  getAllRotationHistory() {
    return Object.fromEntries(this.rotationHistory);
  }
}

// Singleton instance
let rotationSchedulerInstance = null;

/**
 * Get rotation scheduler instance
 */
export function getRotationScheduler() {
  if (!rotationSchedulerInstance) {
    rotationSchedulerInstance = new RotationScheduler();
  }
  return rotationSchedulerInstance;
}

