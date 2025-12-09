/**
 * Replicated Storage - HA storage with replication and conflict detection
 */

import { getStorageManager } from './StorageManager.js';
import { EventEmitter } from 'events';

export class ReplicatedStorage extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.replicas = []; // Array of replica storage managers
    this.replicationMode = 'async'; // 'sync' or 'async'
    this.conflictResolution = 'last-write-wins'; // 'last-write-wins', 'version-vector', 'manual'
    this.versionVectors = new Map(); // key -> { nodeId: version }
    this.pendingReplications = new Map(); // key -> Promise
  }

  /**
   * Initialize replicated storage
   */
  async initialize(storageManager, replicas = [], options = {}) {
    this.storageManager = storageManager;
    this.replicas = replicas;
    this.replicationMode = options.replicationMode || 'async';
    this.conflictResolution = options.conflictResolution || 'last-write-wins';

    // Initialize replicas
    for (const replica of this.replicas) {
      await replica.initialize();
    }

    console.log(`✓ ReplicatedStorage initialized with ${replicas.length} replicas`);
  }

  /**
   * Put with replication
   */
  async put(key, value, options = {}) {
    // Write to primary
    const result = await this.storageManager.put(key, value, options);

    // Update version vector
    this.updateVersionVector(key, 'primary');

    // Replicate to replicas
    if (this.replicationMode === 'sync') {
      await this.replicateSync(key, value, options);
    } else {
      this.replicateAsync(key, value, options);
    }

    return result;
  }

  /**
   * Get with conflict detection
   */
  async get(key) {
    const value = await this.storageManager.get(key);

    // Check for conflicts in replicas
    if (this.replicas.length > 0) {
      const conflicts = await this.detectConflicts(key);
      if (conflicts.length > 0) {
        this.emit('conflict', { key, conflicts });
        // Resolve conflicts based on strategy
        return this.resolveConflict(key, value, conflicts);
      }
    }

    return value;
  }

  /**
   * Synchronous replication
   */
  async replicateSync(key, value, options) {
    const replicationPromises = this.replicas.map(async (replica, index) => {
      try {
        await replica.put(key, value, options);
        this.updateVersionVector(key, `replica-${index}`);
        return { replica: index, success: true };
      } catch (err) {
        console.error(`Replication to replica ${index} failed:`, err);
        return { replica: index, success: false, error: err.message };
      }
    });

    const results = await Promise.all(replicationPromises);
    const failures = results.filter(r => !r.success);

    if (failures.length > 0) {
      this.emit('replication-failure', { key, failures });
    }

    return results;
  }

  /**
   * Asynchronous replication
   */
  replicateAsync(key, value, options) {
    // Don't wait for replication to complete
    this.replicas.forEach(async (replica, index) => {
      try {
        await replica.put(key, value, options);
        this.updateVersionVector(key, `replica-${index}`);
      } catch (err) {
        console.error(`Async replication to replica ${index} failed:`, err);
        this.emit('replication-failure', { key, replica: index, error: err.message });
      }
    });
  }

  /**
   * Detect conflicts between primary and replicas
   */
  async detectConflicts(key) {
    const primaryValue = await this.storageManager.get(key);
    const conflicts = [];

    for (let i = 0; i < this.replicas.length; i++) {
      try {
        const replicaValue = await this.replicas[i].get(key);
        
        // Simple conflict detection: compare values
        if (replicaValue !== null && JSON.stringify(primaryValue) !== JSON.stringify(replicaValue)) {
          conflicts.push({
            replica: i,
            primaryValue,
            replicaValue,
            detectedAt: new Date().toISOString()
          });
        }
      } catch (err) {
        console.warn(`Failed to check replica ${i} for conflicts:`, err.message);
      }
    }

    return conflicts;
  }

  /**
   * Resolve conflict based on strategy
   */
  async resolveConflict(key, primaryValue, conflicts) {
    switch (this.conflictResolution) {
      case 'last-write-wins':
        // Use primary value (already have it)
        return primaryValue;

      case 'version-vector':
        // Use value with highest version
        const versions = this.versionVectors.get(key) || {};
        let maxVersion = -1;
        let winningValue = primaryValue;

        for (const conflict of conflicts) {
          const version = versions[`replica-${conflict.replica}`] || 0;
          if (version > maxVersion) {
            maxVersion = version;
            winningValue = conflict.replicaValue;
          }
        }

        // Update primary with winning value
        if (winningValue !== primaryValue) {
          await this.storageManager.put(key, winningValue);
        }

        return winningValue;

      case 'manual':
        // Emit conflict event and return primary value
        // User must manually resolve
        this.emit('conflict-requires-resolution', { key, primaryValue, conflicts });
        return primaryValue;

      default:
        return primaryValue;
    }
  }

  /**
   * Update version vector for a key
   */
  updateVersionVector(key, nodeId) {
    if (!this.versionVectors.has(key)) {
      this.versionVectors.set(key, {});
    }

    const vector = this.versionVectors.get(key);
    vector[nodeId] = (vector[nodeId] || 0) + 1;
    vector.lastUpdated = Date.now();
    this.versionVectors.set(key, vector);
  }

  /**
   * Sync all data from primary to replicas
   */
  async syncAll() {
    const allKeys = await this.storageManager.list();
    const results = {
      synced: 0,
      failed: 0,
      errors: []
    };

    for (const key of allKeys) {
      try {
        const value = await this.storageManager.get(key);
        if (value !== null) {
          await this.replicateSync(key, value);
          results.synced++;
        }
      } catch (err) {
        results.failed++;
        results.errors.push({ key, error: err.message });
      }
    }

    return results;
  }

  /**
   * Get replication status
   */
  async getReplicationStatus() {
    const status = {
      mode: this.replicationMode,
      conflictResolution: this.conflictResolution,
      replicas: []
    };

    for (let i = 0; i < this.replicas.length; i++) {
      try {
        const replicaStats = await this.replicas[i].getStats();
        status.replicas.push({
          index: i,
          status: 'connected',
          stats: replicaStats
        });
      } catch (err) {
        status.replicas.push({
          index: i,
          status: 'disconnected',
          error: err.message
        });
      }
    }

    return status;
  }
}

// Singleton instance
let replicatedStorageInstance = null;

/**
 * Get replicated storage instance
 */
export function getReplicatedStorage() {
  if (!replicatedStorageInstance) {
    replicatedStorageInstance = new ReplicatedStorage();
  }
  return replicatedStorageInstance;
}
