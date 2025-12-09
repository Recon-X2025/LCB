/**
 * Snapshot Manager - Manages snapshot lifecycle and metadata
 */

import { readFile, writeFile, mkdir, readdir, stat, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import crypto from 'crypto';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getPackageRegistry } from '../packages/packageRegistry.js';
import { getContainerRegistry } from '../containerRuntime/containerRegistry.js';
import { getIdentityStore } from '../auth/IdentityStore.js';
import { getFunctionVersioning } from '../compute/FunctionVersioning.js';
import { getPluginRegistry } from '../plugins/PluginRegistry.js';

export class SnapshotManager {
  constructor() {
    this.snapshotsPath = './data/snapshots';
    this.storageManager = null;
  }

  /**
   * Initialize snapshot manager
   */
  async initialize() {
    await mkdir(this.snapshotsPath, { recursive: true });
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
  }

  /**
   * Create snapshot metadata
   * @param {object} snapshotData - Snapshot data
   * @returns {Promise<object>} - Snapshot metadata
   */
  async createSnapshotMetadata(snapshotData) {
    const snapshotId = `snapshot-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    
    const metadata = {
      id: snapshotId,
      name: snapshotData.name || `Snapshot ${new Date().toISOString()}`,
      description: snapshotData.description || '',
      createdAt: new Date().toISOString(),
      version: '1.0',
      size: 0, // Will be updated after compression
      checksum: '', // Will be updated after compression
      tenant: snapshotData.tenant || 'default',
      includes: {
        kv: snapshotData.includes?.kv !== false,
        queue: snapshotData.includes?.queue !== false,
        plugins: snapshotData.includes?.plugins !== false,
        functions: snapshotData.includes?.functions !== false,
        users: snapshotData.includes?.users !== false,
        cluster: snapshotData.includes?.cluster !== false,
        containers: snapshotData.includes?.containers !== false,
        packages: snapshotData.includes?.packages !== false
      }
    };

    // Store metadata
    const metadataFile = join(this.snapshotsPath, `${snapshotId}.metadata.json`);
    await writeFile(metadataFile, JSON.stringify(metadata, null, 2), 'utf-8');

    return metadata;
  }

  /**
   * Get snapshot metadata
   * @param {string} snapshotId - Snapshot ID
   * @returns {Promise<object|null>} - Snapshot metadata
   */
  async getSnapshotMetadata(snapshotId) {
    const metadataFile = join(this.snapshotsPath, `${snapshotId}.metadata.json`);
    if (!existsSync(metadataFile)) {
      return null;
    }
    return JSON.parse(await readFile(metadataFile, 'utf-8'));
  }

  /**
   * List all snapshots
   * @param {string} tenant - Tenant identifier (optional)
   * @returns {Promise<Array>} - Array of snapshot metadata
   */
  async listSnapshots(tenant = null) {
    if (!existsSync(this.snapshotsPath)) {
      return [];
    }

    const entries = await readdir(this.snapshotsPath, { withFileTypes: true });
    const snapshots = [];

    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith('.metadata.json')) {
        const metadata = JSON.parse(await readFile(join(this.snapshotsPath, entry.name), 'utf-8'));
        if (!tenant || metadata.tenant === tenant) {
          snapshots.push(metadata);
        }
      }
    }

    // Sort by creation date (newest first)
    snapshots.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return snapshots;
  }

  /**
   * Delete snapshot
   * @param {string} snapshotId - Snapshot ID
   * @returns {Promise<boolean>} - True if deleted
   */
  async deleteSnapshot(snapshotId) {
    const metadataFile = join(this.snapshotsPath, `${snapshotId}.metadata.json`);
    const snapshotFile = join(this.snapshotsPath, `${snapshotId}.lcbox`);

    let deleted = false;

    if (existsSync(metadataFile)) {
      await rm(metadataFile, { force: true });
      deleted = true;
    }

    if (existsSync(snapshotFile)) {
      await rm(snapshotFile, { force: true });
    }

    return deleted;
  }

  /**
   * Update snapshot metadata
   * @param {string} snapshotId - Snapshot ID
   * @param {object} updates - Updates to apply
   * @returns {Promise<object>} - Updated metadata
   */
  async updateSnapshotMetadata(snapshotId, updates) {
    const metadata = await this.getSnapshotMetadata(snapshotId);
    if (!metadata) {
      throw new Error(`Snapshot ${snapshotId} not found`);
    }

    const updated = {
      ...metadata,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    const metadataFile = join(this.snapshotsPath, `${snapshotId}.metadata.json`);
    await writeFile(metadataFile, JSON.stringify(updated, null, 2), 'utf-8');

    return updated;
  }
}

// Singleton instance
let managerInstance = null;

/**
 * Get the global snapshot manager instance
 * @returns {SnapshotManager}
 */
export function getSnapshotManager() {
  if (!managerInstance) {
    managerInstance = new SnapshotManager();
  }
  return managerInstance;
}

