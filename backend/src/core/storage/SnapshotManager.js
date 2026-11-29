/**
 * Snapshot Manager - Create, list, and restore snapshots for storage engines
 */

import { getStorageManager } from './StorageManager.js';
import { mkdir, readFile, writeFile, readdir, stat, rm, cp } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import crypto from 'crypto';

export class SnapshotManager {
  constructor({ storageManager = null, snapshotsPath = './data/snapshots/storage' } = {}) {
    this.snapshotsPath = snapshotsPath;
    this.storageManager = storageManager;
    this.initialized = false;
  }

  /**
   * Initialize snapshot manager
   */
  async initialize() {
    if (this.initialized) return;
    await mkdir(this.snapshotsPath, { recursive: true });
    if (!this.storageManager) {
      this.storageManager = getStorageManager();
    }
    await this.storageManager.initialize();
    this.initialized = true;
  }

  /**
   * Create a snapshot of a namespace
   */
  async createSnapshot(namespace, options = {}) {
    await this.initialize();
    const {
      name = null,
      description = '',
      includeMetadata = true,
      excludePrefixes = []
    } = options;

    const snapshotId = `snapshot-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const snapshotName = name || `snapshot-${namespace}-${new Date().toISOString()}`;
    const snapshotDir = join(this.snapshotsPath, snapshotId);

    await mkdir(snapshotDir, { recursive: true });

    try {
      // Get all keys in namespace
      const allKeys = (await this.storageManager.list(namespace)).filter(
        (key) => !excludePrefixes.some((prefix) => key.startsWith(prefix))
      );
      const snapshotData = {
        namespace,
        keys: [],
        metadata: {}
      };

      // Export all key-value pairs
      for (const key of allKeys) {
        const value = await this.storageManager.get(key);
        if (value !== null) {
          snapshotData.keys.push({ key, value });
          
          if (includeMetadata) {
            const tier = this.storageManager.getTier(key);
            snapshotData.metadata[key] = {
              tier,
              lastAccessed: this.storageManager.tierMetadata.get(key)?.lastAccessed || null
            };
          }
        }
      }

      // Save snapshot data
      const snapshotFile = join(snapshotDir, 'snapshot.json');
      await writeFile(snapshotFile, JSON.stringify(snapshotData, null, 2), 'utf-8');

      // Create snapshot metadata
      const metadata = {
        id: snapshotId,
        name: snapshotName,
        description,
        namespace,
        createdAt: new Date().toISOString(),
        keyCount: snapshotData.keys.length,
        size: JSON.stringify(snapshotData).length,
        checksum: this.calculateChecksum(snapshotData)
      };

      const metadataFile = join(snapshotDir, 'metadata.json');
      await writeFile(metadataFile, JSON.stringify(metadata, null, 2), 'utf-8');

      // If engine supports file-based snapshots, create a copy
      const engineInfo = this.storageManager.getEngineInfo();
      if (engineInfo.type === 'sqlite' && engineInfo.config?.options?.dbPath) {
        const dbPath = engineInfo.config.options.dbPath;
        if (existsSync(dbPath)) {
          const snapshotDbPath = join(snapshotDir, 'storage.db');
          await cp(dbPath, snapshotDbPath);
        }
      }

      return metadata;
    } catch (err) {
      // Cleanup on error
      if (existsSync(snapshotDir)) {
        await rm(snapshotDir, { recursive: true, force: true });
      }
      throw err;
    }
  }

  /**
   * List all snapshots
   */
  async listSnapshots(namespace = null) {
    await this.initialize();
    if (!existsSync(this.snapshotsPath)) {
      return [];
    }

    const entries = await readdir(this.snapshotsPath, { withFileTypes: true });
    const snapshots = [];

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const metadataFile = join(this.snapshotsPath, entry.name, 'metadata.json');
        if (existsSync(metadataFile)) {
          try {
            const metadata = JSON.parse(await readFile(metadataFile, 'utf-8'));
            if (!namespace || metadata.namespace === namespace) {
              snapshots.push(metadata);
            }
          } catch (err) {
            console.warn(`Failed to load snapshot metadata for ${entry.name}:`, err.message);
          }
        }
      }
    }

    // Sort by creation date (newest first)
    snapshots.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return snapshots;
  }

  /**
   * Verify snapshot contents against the checksum stored at creation time.
   */
  async verifySnapshot(snapshotId) {
    await this.initialize();
    if (!/^snapshot-\d+-[a-f0-9]{8}$/.test(snapshotId || '')) {
      return { valid: false, reason: 'Invalid snapshot identifier' };
    }

    const snapshotDir = join(this.snapshotsPath, snapshotId);
    const snapshotFile = join(snapshotDir, 'snapshot.json');
    const metadataFile = join(snapshotDir, 'metadata.json');
    if (!existsSync(snapshotFile) || !existsSync(metadataFile)) {
      return { valid: false, reason: 'Snapshot files are missing' };
    }

    try {
      const metadata = JSON.parse(await readFile(metadataFile, 'utf-8'));
      const snapshotData = JSON.parse(await readFile(snapshotFile, 'utf-8'));
      const actualChecksum = this.calculateChecksum(snapshotData);
      const valid = actualChecksum === metadata.checksum;
      return {
        valid,
        snapshotId,
        expectedChecksum: metadata.checksum,
        actualChecksum,
        reason: valid ? null : 'Snapshot checksum mismatch'
      };
    } catch (err) {
      return { valid: false, snapshotId, reason: err.message };
    }
  }

  /**
   * Get snapshot metadata
   */
  async getSnapshot(snapshotId) {
    await this.initialize();
    if (!/^snapshot-\d+-[a-f0-9]{8}$/.test(snapshotId || '')) {
      return null;
    }
    const snapshotDir = join(this.snapshotsPath, snapshotId);
    const metadataFile = join(snapshotDir, 'metadata.json');

    if (!existsSync(metadataFile)) {
      return null;
    }

    return JSON.parse(await readFile(metadataFile, 'utf-8'));
  }

  /**
   * Restore a snapshot
   */
  async restoreSnapshot(snapshotId, options = {}) {
    await this.initialize();
    const {
      namespace = null, // Override namespace
      overwrite = false, // Overwrite existing keys
      replaceNamespace = false,
      excludePrefixes = []
    } = options;

    const snapshotDir = join(this.snapshotsPath, snapshotId);
    const snapshotFile = join(snapshotDir, 'snapshot.json');
    const metadataFile = join(snapshotDir, 'metadata.json');

    if (!existsSync(snapshotFile) || !existsSync(metadataFile)) {
      throw new Error(`Snapshot ${snapshotId} not found`);
    }

    const verification = await this.verifySnapshot(snapshotId);
    if (!verification.valid) {
      throw new Error(verification.reason || 'Snapshot verification failed');
    }

    const metadata = JSON.parse(await readFile(metadataFile, 'utf-8'));
    const snapshotData = JSON.parse(await readFile(snapshotFile, 'utf-8'));

    const targetNamespace = namespace ?? snapshotData.namespace;
    const restored = [];
    const skipped = [];
    const errors = [];

    if (replaceNamespace) {
      const snapshotKeys = new Set(snapshotData.keys.map(({ key }) => (
        namespace && namespace !== snapshotData.namespace
          ? key.replace(snapshotData.namespace, namespace)
          : key
      )));
      const currentKeys = await this.storageManager.list(targetNamespace);
      for (const key of currentKeys) {
        if (
          !snapshotKeys.has(key) &&
          !excludePrefixes.some((prefix) => key.startsWith(prefix))
        ) {
          await this.storageManager.delete(key);
        }
      }
    }

    // Restore each key-value pair
    for (const { key, value } of snapshotData.keys) {
      try {
        // Adjust key namespace if needed
        let targetKey = key;
        if (namespace && namespace !== snapshotData.namespace) {
          targetKey = key.replace(snapshotData.namespace, namespace);
        }

        // Check if key exists
        const exists = await this.storageManager.has(targetKey);
        if (exists && !overwrite) {
          skipped.push(targetKey);
          continue;
        }

        // Restore key
        const tier = snapshotData.metadata?.[key]?.tier || 'warm';
        await this.storageManager.put(targetKey, value, { tier });
        restored.push(targetKey);

        // Restore metadata if available
        if (snapshotData.metadata?.[key]) {
          await this.storageManager.setTier(targetKey, snapshotData.metadata[key].tier);
        }
      } catch (err) {
        errors.push({ key, error: err.message });
      }
    }

    return {
      snapshotId,
      namespace: targetNamespace,
      restored: restored.length,
      skipped: skipped.length,
      errors: errors.length,
      details: {
        restored,
        skipped,
        errors
      }
    };
  }

  /**
   * Delete a snapshot
   */
  async deleteSnapshot(snapshotId) {
    await this.initialize();
    if (!/^snapshot-\d+-[a-f0-9]{8}$/.test(snapshotId || '')) {
      throw new Error('Invalid snapshot identifier');
    }
    const snapshotDir = join(this.snapshotsPath, snapshotId);

    if (!existsSync(snapshotDir)) {
      throw new Error(`Snapshot ${snapshotId} not found`);
    }

    await rm(snapshotDir, { recursive: true, force: true });
    return { success: true, message: `Snapshot ${snapshotId} deleted` };
  }

  /**
   * Calculate checksum for snapshot data
   */
  calculateChecksum(data) {
    const dataString = JSON.stringify(data);
    return crypto.createHash('sha256').update(dataString).digest('hex');
  }
}

// Singleton instance
let snapshotManagerInstance = null;

/**
 * Get snapshot manager instance
 */
export function getSnapshotManager() {
  if (!snapshotManagerInstance) {
    snapshotManagerInstance = new SnapshotManager();
  }
  return snapshotManagerInstance;
}

