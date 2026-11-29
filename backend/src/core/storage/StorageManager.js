import { LocalKVEngine } from './LocalKVEngine.js';
import { LocalSQLiteEngine } from './LocalSQLiteEngine.js';
import { readFile, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Storage Manager with Dependency Injection and Hot-Swap Support
 */
export class StorageManager {
  constructor() {
    this.currentEngine = null;
    this.engineType = null;
    this.configPath = join(__dirname, '../../../config.json');
    this.config = {
      storage: {
        engine: 'local-kv',
        options: { basePath: './data/kv-storage', binaryMode: false }
      }
    };
    this.listeners = new Set(); // For hot-swap notifications
    this.tierMetadata = new Map(); // key -> { tier, lastAccessed, size }
    this.tiers = ['hot', 'warm', 'cold', 'archive']; // Storage tiers
  }

  /**
   * Load configuration from config.json
   */
  async loadConfig() {
    try {
      if (existsSync(this.configPath)) {
        const content = await readFile(this.configPath, 'utf-8');
        this.config = JSON.parse(content);
      } else {
        // Default configuration - use local-kv as default to avoid SQLite build issues
        this.config = {
          storage: {
            engine: 'local-kv', // 'local-kv' or 'sqlite'
            options: {
              // SQLite options
              dbPath: './data/storage.db',
              // LocalKV options
              basePath: './data/kv-storage',
              binaryMode: false
            }
          }
        };
        // Save default config
        await this.saveConfig();
      }
      return this.config;
    } catch (err) {
      console.error('Error loading config:', err);
      // Return default config - use local-kv as default
      return {
        storage: {
          engine: 'local-kv',
          options: {
            basePath: './data/kv-storage',
            binaryMode: false
          }
        }
      };
    }
  }

  /**
   * Save configuration to config.json
   */
  async saveConfig() {
    try {
      await writeFile(this.configPath, JSON.stringify(this.config, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error saving config:', err);
    }
  }

  /**
   * Create storage engine instance
   */
  createEngine(type, options = {}) {
    switch (type) {
      case 'local-kv':
        return new LocalKVEngine();
      case 'sqlite':
        return new LocalSQLiteEngine();
      default:
        throw new Error(`Unknown storage engine type: ${type}`);
    }
  }

  /**
   * Initialize storage manager with engine from config
   */
  async initialize(keyStorage = null) {
    // Initialization is shared by auth, policy and API services. Repeated calls
    // must not recreate the engine or migrate/close the active store.
    if (this.currentEngine) {
      if (keyStorage && !this.keyStorage) {
        const { EncryptedStorage } = await import('../../crypto/EncryptedStorage.js');
        this.currentEngine = new EncryptedStorage(this.currentEngine, keyStorage);
        this.keyStorage = keyStorage;
      }
      return this.currentEngine;
    }

    await this.loadConfig();
    const engineType = this.config.storage.engine;
    const options = this.config.storage.options || {};
    
    this.keyStorage = keyStorage;
    
    // Try to initialize with configured engine, fallback to local-kv on error
    try {
      return await this.swapEngine(engineType, options);
    } catch (err) {
      if (engineType === 'sqlite') {
        console.warn(`Failed to initialize SQLite engine: ${err.message}`);
        console.warn('Falling back to local-kv storage engine...');
        // Update config to use local-kv
        this.config.storage.engine = 'local-kv';
        await this.saveConfig();
        return await this.swapEngine('local-kv', options);
      }
      throw err;
    }
  }

  /**
   * Hot-swap storage engine (dependency injection)
   */
  async swapEngine(engineType, options = {}) {
    const oldEngine = this.currentEngine;
    
    try {
      // Create and initialize new engine
      let newEngine = this.createEngine(engineType, options);
      await newEngine.initialize(options);
      
      // Wrap with encryption if keyStorage is provided
      if (this.keyStorage) {
        const { EncryptedStorage } = await import('../../crypto/EncryptedStorage.js');
        newEngine = new EncryptedStorage(newEngine, this.keyStorage);
      }
      
      // Migrate data if old engine exists
      if (oldEngine && oldEngine !== null) {
        console.log('Migrating data from old engine...');
        await this.migrateData(oldEngine, newEngine);
        
        // Close old engine
        await oldEngine.close();
      }
      
      // Swap engines
      this.currentEngine = newEngine;
      this.engineType = engineType;
      
      // Update config
      this.config.storage.engine = engineType;
      this.config.storage.options = options;
      await this.saveConfig();
      
      // Notify listeners
      this.notifyListeners('engine-swapped', { engineType, options });
      
      console.log(`✓ Swapped to ${engineType} engine`);
      return true;
    } catch (err) {
      console.error('Error swapping engine:', err);
      // Restore old engine on error
      if (oldEngine) {
        this.currentEngine = oldEngine;
      }
      throw err;
    }
  }

  /**
   * Migrate data from old engine to new engine
   */
  async migrateData(oldEngine, newEngine) {
    try {
      const keys = await oldEngine.list();
      let migrated = 0;
      
      for (const key of keys) {
        try {
          const value = await oldEngine.get(key);
          if (value !== null) {
            await newEngine.put(key, value);
            migrated++;
          }
        } catch (err) {
          console.warn(`Failed to migrate key ${key}:`, err);
        }
      }
      
      console.log(`✓ Migrated ${migrated} keys`);
    } catch (err) {
      console.error('Error during migration:', err);
    }
  }

  /**
   * Add listener for storage events
   */
  addListener(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  /**
   * Notify all listeners
   */
  notifyListeners(event, data) {
    this.listeners.forEach(callback => {
      try {
        callback(event, data);
      } catch (err) {
        console.error('Error in storage listener:', err);
      }
    });
  }

  /**
   * Delegate methods to current engine
   */
  async put(key, value, options = {}) {
    if (!this.currentEngine) {
      throw new Error('Storage engine not initialized');
    }
    
    // Policy enforcement is fail-closed: infrastructure errors do not authorize writes.
    const tenant = options.tenant || 'default';
    const { enforceStoragePolicy } = await import('../../policy/PolicyEnforcement.js');
    await enforceStoragePolicy(tenant, 'put', { type: 'storage', key }, {
      user: options.user || {},
      tenant
    });
    
    const tier = options.tier || this.determineTier(key, value);
    const result = await this.currentEngine.put(key, value);
    
    // Track tier metadata
    const size = JSON.stringify(value).length;
    this.tierMetadata.set(key, {
      tier,
      lastAccessed: Date.now(),
      size,
      createdAt: this.tierMetadata.get(key)?.createdAt || Date.now(),
      updatedAt: Date.now()
    });
    
    return result;
  }
  
  /**
   * Determine storage tier for a key
   */
  determineTier(key, value) {
    // Default tier assignment logic
    // Can be customized based on key patterns, value size, etc.
    if (key.startsWith('cache:') || key.startsWith('session:')) {
      return 'hot';
    } else if (key.startsWith('log:') || key.startsWith('audit:')) {
      return 'cold';
    } else if (key.startsWith('archive:')) {
      return 'archive';
    }
    return 'warm'; // Default tier
  }
  
  /**
   * Get tier for a key
   */
  getTier(key) {
    return this.tierMetadata.get(key)?.tier || 'warm';
  }
  
  /**
   * Set tier for a key
   */
  async setTier(key, tier) {
    if (!this.tiers.includes(tier)) {
      throw new Error(`Invalid tier: ${tier}. Must be one of: ${this.tiers.join(', ')}`);
    }
    
    const metadata = this.tierMetadata.get(key) || {
      tier: 'warm',
      lastAccessed: Date.now(),
      size: 0,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    
    metadata.tier = tier;
    metadata.updatedAt = Date.now();
    this.tierMetadata.set(key, metadata);
  }
  
  /**
   * Get storage usage per tier
   */
  getTierUsage() {
    const usage = {
      hot: { keys: 0, size: 0 },
      warm: { keys: 0, size: 0 },
      cold: { keys: 0, size: 0 },
      archive: { keys: 0, size: 0 }
    };
    
    for (const [key, metadata] of this.tierMetadata.entries()) {
      const tier = metadata.tier || 'warm';
      usage[tier].keys++;
      usage[tier].size += metadata.size || 0;
    }
    
    return usage;
  }

  async batchPut(items, options = {}) {
    if (!this.currentEngine) {
      throw new Error('Storage engine not initialized');
    }
    if (!Array.isArray(items)) {
      throw new TypeError('batchPut expects an array of { key, value } items');
    }

    const tenant = options.tenant || 'default';
    const { enforceStoragePolicy } = await import('../../policy/PolicyEnforcement.js');
    await Promise.all(items.map(({ key }) =>
      enforceStoragePolicy(tenant, 'put', { type: 'storage', key }, {
        user: options.user || {},
        tenant
      })
    ));

    const result = await this.currentEngine.batchPut(items);
    for (const { key, value } of items) {
      this.tierMetadata.set(key, {
        tier: options.tier || this.determineTier(key, value),
        lastAccessed: Date.now(),
        size: JSON.stringify(value).length,
        createdAt: this.tierMetadata.get(key)?.createdAt || Date.now(),
        updatedAt: Date.now()
      });
    }
    return result;
  }

  async batchDelete(keys, options = {}) {
    if (!this.currentEngine) {
      throw new Error('Storage engine not initialized');
    }
    if (!Array.isArray(keys)) {
      throw new TypeError('batchDelete expects an array of keys');
    }

    const tenant = options.tenant || 'default';
    const { enforceStoragePolicy } = await import('../../policy/PolicyEnforcement.js');
    await Promise.all(keys.map((key) =>
      enforceStoragePolicy(tenant, 'delete', { type: 'storage', key }, {
        user: options.user || {},
        tenant
      })
    ));

    const result = await this.currentEngine.batchDelete(keys);
    for (const key of keys) {
      this.tierMetadata.delete(key);
    }
    return result;
  }

  async get(key) {
    if (!this.currentEngine) {
      throw new Error('Storage engine not initialized');
    }
    
    const value = await this.currentEngine.get(key);
    
    // Update access metadata
    if (value !== null && this.tierMetadata.has(key)) {
      const metadata = this.tierMetadata.get(key);
      metadata.lastAccessed = Date.now();
      this.tierMetadata.set(key, metadata);
    }
    
    return value;
  }

  async delete(key, options = {}) {
    if (!this.currentEngine) {
      throw new Error('Storage engine not initialized');
    }
    const tenant = options.tenant || 'default';
    const { enforceStoragePolicy } = await import('../../policy/PolicyEnforcement.js');
    await enforceStoragePolicy(tenant, 'delete', { type: 'storage', key }, {
      user: options.user || {},
      tenant
    });
    const result = await this.currentEngine.delete(key);
    if (result) {
      this.tierMetadata.delete(key);
    }
    return result;
  }

  async list(prefix = '') {
    if (!this.currentEngine) {
      throw new Error('Storage engine not initialized');
    }
    return this.currentEngine.list(prefix);
  }

  async has(key) {
    if (!this.currentEngine) {
      throw new Error('Storage engine not initialized');
    }
    return this.currentEngine.has(key);
  }

  async getStats() {
    if (!this.currentEngine) {
      return {
        engine: 'none',
        totalKeys: 0,
        totalSize: 0
      };
    }
    return await this.currentEngine.getStats();
  }

  /**
   * Get current engine info
   */
  getEngineInfo() {
    return {
      type: this.engineType,
      engine: this.currentEngine?.constructor.name || 'None',
      config: this.config?.storage || {}
    };
  }

  /**
   * Close storage manager
   */
  async close() {
    if (this.currentEngine) {
      await this.currentEngine.close();
      this.currentEngine = null;
    }
  }
}

// Singleton instance
let storageManagerInstance = null;

/**
 * Get or create storage manager instance
 */
export function getStorageManager() {
  if (!storageManagerInstance) {
    storageManagerInstance = new StorageManager();
  }
  return storageManagerInstance;
}

