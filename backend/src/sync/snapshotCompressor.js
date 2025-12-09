/**
 * Snapshot Compressor - Creates compressed and encrypted snapshot files
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { createWriteStream, createReadStream } from 'fs';
import { join } from 'path';
import { createGzip } from 'zlib';
import { pipeline } from 'stream/promises';
import { createHash } from 'crypto';
import { AESEncryption } from '../crypto/AESEncryption.js';
import { KeyStorage } from '../crypto/KeyStorage.js';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getPackageRegistry } from '../packages/packageRegistry.js';
import { getContainerRegistry } from '../containerRuntime/containerRegistry.js';
import { getIdentityStore } from '../auth/IdentityStore.js';
import { getFunctionVersioning } from '../compute/FunctionVersioning.js';
import { getPluginRegistry } from '../plugins/PluginRegistry.js';
import { getSnapshotManager } from './snapshotManager.js';
import { getAsyncFileSystem } from '../core/fs/AsyncFileSystem.js';
import { readdir } from 'fs/promises';
import { existsSync } from 'fs';

export class SnapshotCompressor {
  constructor() {
    this.snapshotsPath = './data/snapshots';
    this.keyStorage = null;
    this.asyncFS = getAsyncFileSystem();
  }

  /**
   * Initialize compressor
   */
  async initialize() {
    await mkdir(this.snapshotsPath, { recursive: true });
    const keystorePath = './data/keystore.json';
    this.keyStorage = new KeyStorage(keystorePath);
    await this.keyStorage.initialize();
  }

  /**
   * Collect all data for snapshot
   * @param {object} includes - What to include in snapshot
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Collected snapshot data
   */
  async collectSnapshotData(includes, tenant = 'default') {
    const data = {
      metadata: {
        version: '1.0',
        createdAt: new Date().toISOString(),
        tenant
      },
      kv: {},
      queue: {},
      plugins: [],
      functions: [],
      users: [],
      cluster: {},
      containers: [],
      packages: []
    };

    // Collect KV state
    if (includes.kv) {
      try {
        const storageManager = getStorageManager();
        const kvKeys = await storageManager.list(`${tenant}.kv.`);
        for (const key of kvKeys) {
          const value = await storageManager.get(key);
          if (value !== null) {
            const cleanKey = key.replace(`${tenant}.kv.`, '');
            data.kv[cleanKey] = value;
          }
        }
      } catch (err) {
        console.warn('Failed to collect KV state:', err.message);
      }
    }

    // Collect queue state (simplified - would need actual queue service)
    if (includes.queue) {
      try {
        // Queue state would be collected from queue service
        data.queue = { queues: [] };
      } catch (err) {
        console.warn('Failed to collect queue state:', err.message);
      }
    }

    // Collect plugin state
    if (includes.plugins) {
      try {
        const pluginRegistry = getPluginRegistry();
        if (pluginRegistry) {
          const plugins = pluginRegistry.getAllPlugins();
          data.plugins = plugins.map(p => ({
            id: p.id,
            name: p.name,
            version: p.version,
            enabled: p.enabled
          }));
        }
      } catch (err) {
        console.warn('Failed to collect plugin state:', err.message);
      }
    }

    // Collect function versions
    if (includes.functions) {
      try {
        const functionsPath = './functions';
        if (existsSync(functionsPath)) {
          const functionDirs = await readdir(functionsPath, { withFileTypes: true });
          for (const dir of functionDirs) {
            if (dir.isDirectory()) {
              const functionId = dir.name;
              const functionVersioning = getFunctionVersioning(functionsPath);
              const versions = await functionVersioning.listVersions(functionId);
              const config = await functionVersioning.getFunctionConfig(functionId);
              
              data.functions.push({
                id: functionId,
                config,
                versions: versions.map(v => ({
                  version: v.version,
                  createdAt: v.createdAt,
                  checksum: v.checksum,
                  author: v.author,
                  changelog: v.changelog
                }))
              });
            }
          }
        }
      } catch (err) {
        console.warn('Failed to collect function state:', err.message);
      }
    }

    // Collect user accounts (without sensitive data)
    if (includes.users) {
      try {
        const identityStore = getIdentityStore();
        if (identityStore) {
          const users = identityStore.getAllUsers();
          data.users = users.map(u => ({
            id: u.id,
            username: u.username,
            role: u.role,
            tenant: u.tenant,
            createdAt: u.createdAt
            // Exclude password hashes and sensitive data
          }));
        }
      } catch (err) {
        console.warn('Failed to collect user state:', err.message);
      }
    }

    // Collect cluster metadata
    if (includes.cluster) {
      try {
        // Cluster metadata would be collected from cluster manager
        data.cluster = {
          enabled: false,
          nodes: []
        };
      } catch (err) {
        console.warn('Failed to collect cluster state:', err.message);
      }
    }

    // Collect containers
    if (includes.containers) {
      try {
        const containerRegistry = getContainerRegistry();
        if (containerRegistry) {
          const containers = await containerRegistry.list(tenant);
          data.containers = containers.map(c => ({
            id: c.id,
            name: c.name,
            image: c.image,
            command: c.command,
            env: c.env,
            resourceLimits: c.resourceLimits
            // Exclude runtime state
          }));
        }
      } catch (err) {
        console.warn('Failed to collect container state:', err.message);
      }
    }

    // Collect packages
    if (includes.packages) {
      try {
        const packageRegistry = getPackageRegistry();
        if (packageRegistry) {
          const packages = await packageRegistry.list(tenant);
          data.packages = packages.map(p => ({
            name: p.name,
            version: p.version,
            enabled: p.enabled,
            exports: p.exports
          }));
        }
      } catch (err) {
        console.warn('Failed to collect package state:', err.message);
      }
    }

    return data;
  }

  /**
   * Create snapshot file
   * @param {object} snapshotData - Snapshot data
   * @param {object} metadata - Snapshot metadata
   * @returns {Promise<string>} - Path to created snapshot file
   */
  async createSnapshotFile(snapshotData, metadata) {
    const snapshotId = metadata.id;
    const snapshotFile = join(this.snapshotsPath, `${snapshotId}.lcbox`);

    // Create temporary directory for snapshot contents
    const tempDir = join(this.snapshotsPath, `temp-${snapshotId}`);
    await mkdir(tempDir, { recursive: true });

    try {
      // Write metadata.json and snapshot data using async file system (batched)
      const metadataFile = join(tempDir, 'metadata.json');
      const dataFile = join(tempDir, 'snapshot.json');
      
      await this.asyncFS.batchWrite([
        { path: metadataFile, content: JSON.stringify(metadata, null, 2) },
        { path: dataFile, content: JSON.stringify(snapshotData, null, 2) }
      ]);

      // Create archive data
      const archiveData = JSON.stringify({
        metadata,
        data: snapshotData
      });

      // Compress with gzip
      const compressed = await this.compressData(archiveData);

      // Encrypt compressed data
      const encryptionKey = await this.keyStorage.getEncryptionKey('snapshots');
      const encryption = new AESEncryption(encryptionKey);
      const encrypted = encryption.encryptToString(compressed.toString('base64'));

      // Write encrypted snapshot file using async file system
      await this.asyncFS.write(snapshotFile, encrypted, 'utf-8');

      // Calculate checksum
      const checksum = createHash('sha256').update(encrypted).digest('hex');

      // Get file size
      const stats = await (await import('fs/promises')).stat(snapshotFile);
      const size = stats.size;

      // Update metadata with size and checksum
      const snapshotManager = getSnapshotManager();
      await snapshotManager.updateSnapshotMetadata(snapshotId, {
        size,
        checksum
      });

      return snapshotFile;
    } finally {
      // Cleanup temp directory
      try {
        await rm(tempDir, { recursive: true, force: true });
      } catch (err) {
        console.warn('Failed to cleanup temp directory:', err.message);
      }
    }
  }

  /**
   * Compress data using gzip
   * @param {string} data - Data to compress
   * @returns {Promise<Buffer>} - Compressed data
   */
  async compressData(data) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      const gzip = createGzip();
      
      gzip.on('data', (chunk) => chunks.push(chunk));
      gzip.on('end', () => resolve(Buffer.concat(chunks)));
      gzip.on('error', reject);
      
      gzip.write(data);
      gzip.end();
    });
  }

  /**
   * Create a complete snapshot
   * @param {object} options - Snapshot options
   * @returns {Promise<object>} - Created snapshot metadata
   */
  async createSnapshot(options = {}) {
    const {
      name,
      description,
      includes = {},
      tenant = 'default'
    } = options;

    // Create metadata
    const snapshotManager = getSnapshotManager();
    const metadata = await snapshotManager.createSnapshotMetadata({
      name,
      description,
      includes,
      tenant
    });

    // Collect data
    const snapshotData = await this.collectSnapshotData(metadata.includes, tenant);

    // Create snapshot file
    const snapshotFile = await this.createSnapshotFile(snapshotData, metadata);

    return {
      ...metadata,
      file: snapshotFile
    };
  }
}

// Singleton instance
let compressorInstance = null;

/**
 * Get the global snapshot compressor instance
 * @returns {SnapshotCompressor}
 */
export function getSnapshotCompressor() {
  if (!compressorInstance) {
    compressorInstance = new SnapshotCompressor();
  }
  return compressorInstance;
}

