/**
 * Erasure Service
 * Handles data erasure requests for privacy compliance
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { getAuditLogger } from '../audit/AuditLogger.js';
import { getFeatureStore } from '../features/FeatureStore.js';

/**
 * Erasure Service
 * Provides data erasure capabilities for privacy compliance
 */
export class ErasureService {
  constructor() {
    this.storageManager = null;
    this.auditLogger = null;
    this.featureStore = null;
  }
  
  /**
   * Initialize erasure service
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    this.auditLogger = getAuditLogger();
    await this.auditLogger.initialize();
    
    try {
      this.featureStore = getFeatureStore();
      await this.featureStore.initialize();
    } catch (err) {
      console.warn('Feature store not available for erasure:', err.message);
    }
    
    console.log('✓ Erasure service initialized');
  }
  
  /**
   * Erase data by key pattern
   */
  async eraseByPattern(pattern, options = {}) {
    const {
      dryRun = false,
      resourceType = null,
      confirm = false
    } = options;
    
    if (!confirm && !dryRun) {
      throw new Error('Erasure requires confirmation. Set confirm=true or use dryRun=true');
    }
    
    // Find matching keys
    const keys = await this.storageManager.list(pattern);
    
    if (keys.length === 0) {
      return {
        erased: 0,
        keys: [],
        dryRun
      };
    }
    
    // Filter by resource type if specified
    let filteredKeys = keys;
    if (resourceType) {
      filteredKeys = keys.filter(key => key.startsWith(`${resourceType}:`));
    }
    
    if (dryRun) {
      return {
        dryRun: true,
        keys: filteredKeys,
        count: filteredKeys.length
      };
    }
    
    // Erase keys
    const erased = [];
    const failed = [];
    
    for (const key of filteredKeys) {
      try {
        await this.storageManager.delete(key);
        erased.push(key);
      } catch (err) {
        failed.push({ key, error: err.message });
      }
    }
    
    // Log audit entry
    await this.auditLogger.log({
      event: 'data-erased',
      userId: options.userId || 'system',
      metadata: {
        pattern,
        resourceType,
        keysErased: erased.length,
        keysFailed: failed.length
      },
      success: failed.length === 0
    });
    
    return {
      erased: erased.length,
      failed: failed.length,
      keys: erased,
      errors: failed,
      dryRun: false
    };
  }
  
  /**
   * Erase data by user ID
   */
  async eraseByUserId(userId, options = {}) {
    const {
      dryRun = false,
      confirm = false
    } = options;
    
    if (!confirm && !dryRun) {
      throw new Error('Erasure requires confirmation. Set confirm=true or use dryRun=true');
    }
    
    // Find all keys related to user
    const patterns = [
      `user:${userId}`,
      `user:${userId}:*`,
      `kv:user:${userId}`,
      `kv:user:${userId}:*`,
      `queue:user:${userId}`,
      `queue:user:${userId}:*`
    ];
    
    const allKeys = new Set();
    
    for (const pattern of patterns) {
      const keys = await this.storageManager.list(pattern);
      keys.forEach(key => allKeys.add(key));
    }
    
    // Also check feature store
    if (this.featureStore) {
      try {
        const features = await this.featureStore.listFeatures(`user:${userId}`);
        features.forEach(f => allKeys.add(`feature:${f.key}`));
      } catch (err) {
        console.warn('Failed to list features for erasure:', err.message);
      }
    }
    
    const keys = Array.from(allKeys);
    
    if (dryRun) {
      return {
        dryRun: true,
        userId,
        keys,
        count: keys.length
      };
    }
    
    // Erase keys
    const erased = [];
    const failed = [];
    
    for (const key of keys) {
      try {
        await this.storageManager.delete(key);
        erased.push(key);
      } catch (err) {
        failed.push({ key, error: err.message });
      }
    }
    
    // Erase features
    if (this.featureStore) {
      try {
        const features = await this.featureStore.listFeatures(`user:${userId}`);
        for (const feature of features) {
          try {
            await this.featureStore.deleteFeature(feature.key);
            erased.push(`feature:${feature.key}`);
          } catch (err) {
            failed.push({ key: `feature:${feature.key}`, error: err.message });
          }
        }
      } catch (err) {
        console.warn('Failed to erase features:', err.message);
      }
    }
    
    // Log audit entry
    await this.auditLogger.log({
      event: 'user-data-erased',
      userId: options.requestingUserId || 'system',
      metadata: {
        targetUserId: userId,
        keysErased: erased.length,
        keysFailed: failed.length
      },
      success: failed.length === 0
    });
    
    return {
      erased: erased.length,
      failed: failed.length,
      userId,
      keys: erased,
      errors: failed,
      dryRun: false
    };
  }
  
  /**
   * Erase data by tenant
   */
  async eraseByTenant(tenant, options = {}) {
    const {
      dryRun = false,
      confirm = false
    } = options;
    
    if (!confirm && !dryRun) {
      throw new Error('Erasure requires confirmation. Set confirm=true or use dryRun=true');
    }
    
    // Find all keys for tenant
    const patterns = [
      `${tenant}:*`,
      `kv:${tenant}:*`,
      `queue:${tenant}:*`
    ];
    
    const allKeys = new Set();
    
    for (const pattern of patterns) {
      const keys = await this.storageManager.list(pattern);
      keys.forEach(key => allKeys.add(key));
    }
    
    const keys = Array.from(allKeys);
    
    if (dryRun) {
      return {
        dryRun: true,
        tenant,
        keys,
        count: keys.length
      };
    }
    
    // Erase keys
    const erased = [];
    const failed = [];
    
    for (const key of keys) {
      try {
        await this.storageManager.delete(key);
        erased.push(key);
      } catch (err) {
        failed.push({ key, error: err.message });
      }
    }
    
    // Log audit entry
    await this.auditLogger.log({
      event: 'tenant-data-erased',
      userId: options.userId || 'system',
      metadata: {
        tenant,
        keysErased: erased.length,
        keysFailed: failed.length
      },
      success: failed.length === 0
    });
    
    return {
      erased: erased.length,
      failed: failed.length,
      tenant,
      keys: erased,
      errors: failed,
      dryRun: false
    };
  }
  
  /**
   * Erase data by resource type
   */
  async eraseByResourceType(resourceType, options = {}) {
    const {
      dryRun = false,
      confirm = false,
      age = null // Only erase items older than this many days
    } = options;
    
    if (!confirm && !dryRun) {
      throw new Error('Erasure requires confirmation. Set confirm=true or use dryRun=true');
    }
    
    // Find all keys for resource type
    const keys = await this.storageManager.list(`${resourceType}:`);
    
    let filteredKeys = keys;
    
    // Filter by age if specified
    if (age !== null) {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - age);
      
      const items = [];
      for (const key of keys) {
        const item = await this.storageManager.get(key);
        if (item) {
          const itemDate = this.getItemDate(item);
          if (itemDate && itemDate < cutoffDate) {
            items.push(key);
          }
        }
      }
      filteredKeys = items;
    }
    
    if (dryRun) {
      return {
        dryRun: true,
        resourceType,
        keys: filteredKeys,
        count: filteredKeys.length
      };
    }
    
    // Erase keys
    const erased = [];
    const failed = [];
    
    for (const key of filteredKeys) {
      try {
        await this.storageManager.delete(key);
        erased.push(key);
      } catch (err) {
        failed.push({ key, error: err.message });
      }
    }
    
    // Log audit entry
    await this.auditLogger.log({
      event: 'resource-type-erased',
      userId: options.userId || 'system',
      metadata: {
        resourceType,
        age,
        keysErased: erased.length,
        keysFailed: failed.length
      },
      success: failed.length === 0
    });
    
    return {
      erased: erased.length,
      failed: failed.length,
      resourceType,
      keys: erased,
      errors: failed,
      dryRun: false
    };
  }
  
  /**
   * Get item date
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
   * Verify erasure
   */
  async verifyErasure(pattern) {
    const keys = await this.storageManager.list(pattern);
    
    return {
      verified: keys.length === 0,
      remainingKeys: keys,
      count: keys.length
    };
  }
}

// Singleton instance
let erasureServiceInstance = null;

export function getErasureService() {
  if (!erasureServiceInstance) {
    erasureServiceInstance = new ErasureService();
  }
  return erasureServiceInstance;
}

