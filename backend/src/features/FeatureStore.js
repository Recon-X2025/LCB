/**
 * Feature Store
 * Local feature store for deterministic feature lookups
 * Stored in KV/SQLite with ACID-like guarantees
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import crypto from 'crypto';

/**
 * Feature Store
 * Manages feature storage and retrieval with ACID-like guarantees
 */
export class FeatureStore {
  constructor(config = {}) {
    this.storageManager = null;
    this.featurePrefix = config.featurePrefix || 'feature:';
    this.versionPrefix = config.versionPrefix || 'feature-version:';
    this.lockPrefix = config.lockPrefix || 'feature-lock:';
    this.lockTimeout = config.lockTimeout || 5000; // 5 seconds
    this.activeLocks = new Map(); // featureKey -> lockInfo
  }
  
  /**
   * Initialize feature store
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    // Clean up expired locks
    this.startLockCleanup();
    
    console.log('✓ Feature store initialized');
  }
  
  /**
   * Start lock cleanup interval
   */
  startLockCleanup() {
    setInterval(() => {
      this.cleanupExpiredLocks();
    }, 1000); // Check every second
  }
  
  /**
   * Clean up expired locks
   */
  cleanupExpiredLocks() {
    const now = Date.now();
    for (const [key, lockInfo] of this.activeLocks.entries()) {
      if (now > lockInfo.expiresAt) {
        this.activeLocks.delete(key);
      }
    }
  }
  
  /**
   * Acquire lock for feature key
   */
  async acquireLock(featureKey, timeout = this.lockTimeout) {
    const lockKey = `${this.lockPrefix}${featureKey}`;
    const lockId = crypto.randomBytes(16).toString('hex');
    const expiresAt = Date.now() + timeout;
    
    // Check if lock exists
    const existingLock = this.activeLocks.get(featureKey);
    if (existingLock && existingLock.expiresAt > Date.now()) {
      throw new Error(`Feature ${featureKey} is locked`);
    }
    
    // Acquire lock
    this.activeLocks.set(featureKey, {
      lockId,
      expiresAt,
      acquiredAt: Date.now()
    });
    
    return lockId;
  }
  
  /**
   * Release lock for feature key
   */
  async releaseLock(featureKey, lockId) {
    const lockInfo = this.activeLocks.get(featureKey);
    if (lockInfo && lockInfo.lockId === lockId) {
      this.activeLocks.delete(featureKey);
      return true;
    }
    return false;
  }
  
  /**
   * Create or update a feature
   */
  async putFeature(featureKey, value, metadata = {}) {
    // Acquire lock
    const lockId = await this.acquireLock(featureKey);
    
    try {
      // Get current version
      const currentFeature = await this.getFeature(featureKey, false);
      const currentVersion = currentFeature ? currentFeature.version : 0;
      const newVersion = currentVersion + 1;
      
      // Create feature object
      const feature = {
        key: featureKey,
        value,
        version: newVersion,
        metadata: {
          ...metadata,
          createdAt: currentFeature ? currentFeature.metadata.createdAt : new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        checksum: this.calculateChecksum(value)
      };
      
      // Store feature
      await this.storageManager.put(`${this.featurePrefix}${featureKey}`, feature);
      
      // Store version history
      await this.storageManager.put(
        `${this.versionPrefix}${featureKey}:${newVersion}`,
        {
          version: newVersion,
          value,
          timestamp: new Date().toISOString(),
          metadata
        }
      );
      
      return feature;
    } finally {
      await this.releaseLock(featureKey, lockId);
    }
  }
  
  /**
   * Get a feature
   */
  async getFeature(featureKey, includeHistory = false) {
    const feature = await this.storageManager.get(`${this.featurePrefix}${featureKey}`);
    
    if (!feature) {
      return null;
    }
    
    // Verify checksum
    const calculatedChecksum = this.calculateChecksum(feature.value);
    if (calculatedChecksum !== feature.checksum) {
      throw new Error(`Checksum mismatch for feature ${featureKey}`);
    }
    
    if (includeHistory) {
      // Get version history
      const history = await this.getFeatureHistory(featureKey);
      return {
        ...feature,
        history
      };
    }
    
    return feature;
  }
  
  /**
   * Get feature by version
   */
  async getFeatureVersion(featureKey, version) {
    const versionData = await this.storageManager.get(
      `${this.versionPrefix}${featureKey}:${version}`
    );
    
    if (!versionData) {
      throw new Error(`Version ${version} not found for feature ${featureKey}`);
    }
    
    return versionData;
  }
  
  /**
   * Get feature history
   */
  async getFeatureHistory(featureKey, limit = 10) {
    const versionKeys = await this.storageManager.list(`${this.versionPrefix}${featureKey}:`);
    const versions = [];
    
    for (const key of versionKeys) {
      const versionData = await this.storageManager.get(key);
      if (versionData) {
        versions.push(versionData);
      }
    }
    
    // Sort by version descending
    versions.sort((a, b) => b.version - a.version);
    
    return versions.slice(0, limit);
  }
  
  /**
   * Delete a feature
   */
  async deleteFeature(featureKey) {
    // Acquire lock
    const lockId = await this.acquireLock(featureKey);
    
    try {
      // Delete feature
      await this.storageManager.delete(`${this.featurePrefix}${featureKey}`);
      
      // Delete version history
      const versionKeys = await this.storageManager.list(`${this.versionPrefix}${featureKey}:`);
      for (const key of versionKeys) {
        await this.storageManager.delete(key);
      }
      
      return true;
    } finally {
      await this.releaseLock(featureKey, lockId);
    }
  }
  
  /**
   * List features
   */
  async listFeatures(prefix = '', filters = {}) {
    const featureKeys = await this.storageManager.list(`${this.featurePrefix}${prefix}`);
    const features = [];
    
    for (const key of featureKeys) {
      const featureKey = key.replace(this.featurePrefix, '');
      const feature = await this.getFeature(featureKey);
      
      if (feature) {
        // Apply filters
        if (filters.metadata) {
          let matches = true;
          for (const [filterKey, filterValue] of Object.entries(filters.metadata)) {
            if (feature.metadata[filterKey] !== filterValue) {
              matches = false;
              break;
            }
          }
          if (!matches) continue;
        }
        
        features.push(feature);
      }
    }
    
    return features;
  }
  
  /**
   * Batch put features (transaction-like)
   */
  async batchPutFeatures(features) {
    const locks = [];
    
    try {
      // Acquire all locks
      for (const { key } of features) {
        const lockId = await this.acquireLock(key);
        locks.push({ key, lockId });
      }
      
      // Put all features
      const results = [];
      for (const { key, value, metadata } of features) {
        const feature = await this.putFeature(key, value, metadata);
        results.push(feature);
      }
      
      return results;
    } catch (err) {
      // Release all locks on error
      for (const { key, lockId } of locks) {
        await this.releaseLock(key, lockId);
      }
      throw err;
    } finally {
      // Release all locks
      for (const { key, lockId } of locks) {
        await this.releaseLock(key, lockId);
      }
    }
  }
  
  /**
   * Batch get features
   */
  async batchGetFeatures(featureKeys) {
    const features = [];
    
    for (const key of featureKeys) {
      const feature = await this.getFeature(key);
      features.push(feature);
    }
    
    return features;
  }
  
  /**
   * Calculate checksum for value
   */
  calculateChecksum(value) {
    const valueStr = JSON.stringify(value);
    return crypto.createHash('sha256').update(valueStr).digest('hex');
  }
  
  /**
   * Verify feature integrity
   */
  async verifyFeature(featureKey) {
    const feature = await this.getFeature(featureKey);
    
    if (!feature) {
      return { valid: false, error: 'Feature not found' };
    }
    
    // Verify checksum
    const calculatedChecksum = this.calculateChecksum(feature.value);
    if (calculatedChecksum !== feature.checksum) {
      return { valid: false, error: 'Checksum mismatch' };
    }
    
    // Verify version history
    const history = await this.getFeatureHistory(featureKey);
    const expectedVersion = feature.version;
    const latestHistoryVersion = history.length > 0 ? history[0].version : 0;
    
    if (expectedVersion !== latestHistoryVersion) {
      return { valid: false, error: 'Version mismatch' };
    }
    
    return { valid: true, feature };
  }
  
  /**
   * Get feature statistics
   */
  async getStatistics() {
    const featureKeys = await this.storageManager.list(this.featurePrefix);
    
    return {
      totalFeatures: featureKeys.length,
      totalVersions: 0, // Would need to count all version keys
      storageSize: 0 // Would need to calculate from storage
    };
  }
}

// Singleton instance
let featureStoreInstance = null;

export function getFeatureStore(config = {}) {
  if (!featureStoreInstance) {
    featureStoreInstance = new FeatureStore(config);
  }
  return featureStoreInstance;
}

