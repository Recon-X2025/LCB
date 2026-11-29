import { IStorageEngine } from './IStorageEngine.js';
import { readFile, writeFile, mkdir, unlink, readdir } from 'fs/promises';
import { join, dirname } from 'path';
import { existsSync } from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Local File-Based Key-Value Storage Engine
 * Stores data as JSON files or binary chunks
 */
export class LocalKVEngine extends IStorageEngine {
  constructor() {
    super();
    this.basePath = null;
    this.binaryMode = false;
    this.keysCache = null;
  }

  async initialize(config = {}) {
    // Default to data directory
    this.basePath = config.basePath || join(__dirname, '../../../data/kv-storage');
    this.binaryMode = config.binaryMode || false;
    
    // Ensure directory exists
    if (!existsSync(this.basePath)) {
      await mkdir(this.basePath, { recursive: true });
    }
    
    // Load keys cache
    await this.refreshKeysCache();
    
    console.log(`✓ LocalKVEngine initialized at: ${this.basePath}`);
  }

  encodeKey(key) {
    if (typeof key !== 'string' || key.length === 0) {
      throw new TypeError('Storage key must be a non-empty string');
    }
    // Keep existing safe-key paths stable. Encode all other keys reversibly so
    // distinct keys such as "tenant/a" and "tenant_a" cannot collide.
    return /^[a-zA-Z0-9._-]+$/.test(key)
      ? key
      : `~b64~${Buffer.from(key, 'utf-8').toString('base64url')}`;
  }

  decodeKey(fileKey) {
    if (!fileKey.startsWith('~b64~')) {
      return fileKey;
    }
    try {
      return Buffer.from(fileKey.slice(5), 'base64url').toString('utf-8');
    } catch {
      return null;
    }
  }

  getFilePath(key) {
    const encodedKey = this.encodeKey(key);
    const extension = this.binaryMode ? '.bin' : '.json';
    return join(this.basePath, `${encodedKey}${extension}`);
  }

  getLegacyFilePath(key) {
    this.encodeKey(key); // Validate key using the same contract.
    const sanitizedKey = key.replace(/[^a-zA-Z0-9._-]/g, '_');
    const extension = this.binaryMode ? '.bin' : '.json';
    return join(this.basePath, `${sanitizedKey}${extension}`);
  }

  getTombstonePath(key) {
    const encodedKey = Buffer.from(key, 'utf-8').toString('base64url');
    return join(this.basePath, `~deleted~${encodedKey}.tombstone`);
  }

  async migrateLegacyKey(key) {
    const newPath = this.getFilePath(key);
    const legacyPath = this.getLegacyFilePath(key);
    if (
      newPath === legacyPath ||
      existsSync(newPath) ||
      existsSync(this.getTombstonePath(key)) ||
      !existsSync(legacyPath)
    ) {
      return;
    }

    // Legacy filenames were lossy. Claim the old file for the first requested
    // logical key, then move it to the reversible path so future access is safe.
    const contents = await readFile(legacyPath);
    await writeFile(newPath, contents);
    try {
      await unlink(legacyPath);
    } catch (err) {
      if (err.code !== 'ENOENT') {
        throw err;
      }
    }
    await this.refreshKeysCache();
  }

  async put(key, value) {
    const filePath = this.getFilePath(key);
    const tombstonePath = this.getTombstonePath(key);
    if (existsSync(tombstonePath)) {
      await unlink(tombstonePath);
    }
    
    try {
      if (this.binaryMode && Buffer.isBuffer(value)) {
        // Binary mode - write as-is
        await writeFile(filePath, value);
      } else {
        // JSON mode - serialize value
        const serialized = JSON.stringify(value, null, 2);
        await writeFile(filePath, serialized, 'utf-8');
      }
      
      // Update cache
      if (!this.keysCache.includes(key)) {
        this.keysCache.push(key);
      }
      
      return true;
    } catch (err) {
      console.error(`Error writing key ${key}:`, err);
      throw err;
    }
  }

  async batchPut(items) {
    if (!Array.isArray(items)) {
      throw new TypeError('batchPut expects an array of { key, value } items');
    }
    await Promise.all(items.map(({ key, value }) => this.put(key, value)));
    return true;
  }

  async batchDelete(keys) {
    if (!Array.isArray(keys)) {
      throw new TypeError('batchDelete expects an array of keys');
    }
    const results = await Promise.all(keys.map((key) => this.delete(key)));
    return results.every(Boolean);
  }

  async get(key) {
    const filePath = this.getFilePath(key);

    if (!existsSync(filePath)) {
      if (existsSync(this.getTombstonePath(key))) {
        return null;
      }
      await this.migrateLegacyKey(key);
    }
    if (!existsSync(filePath)) {
      return null;
    }
    
    try {
      if (this.binaryMode) {
        // Binary mode - read as buffer
        return await readFile(filePath);
      } else {
        // JSON mode - parse JSON
        const content = await readFile(filePath, 'utf-8');
        return JSON.parse(content);
      }
    } catch (err) {
      console.error(`Error reading key ${key}:`, err);
      return null;
    }
  }

  async delete(key) {
    const filePath = this.getFilePath(key);
    const legacyPath = this.getLegacyFilePath(key);
    const hasCurrent = existsSync(filePath);
    const hasLegacy = legacyPath !== filePath && existsSync(legacyPath);

    if (!hasCurrent && !hasLegacy) {
      return false;
    }

    try {
      if (hasCurrent) {
        await unlink(filePath);
        // Keep a separate legacy file (which may belong to a colliding safe key)
        // but prevent this logical key from falling back to it after deletion.
        if (hasLegacy) {
          await writeFile(this.getTombstonePath(key), '');
        }
      } else if (hasLegacy) {
        await unlink(legacyPath);
      }

      await this.refreshKeysCache();
      return true;
    } catch (err) {
      console.error(`Error deleting key ${key}:`, err);
      return false;
    }
  }

  async list(prefix = '') {
    if (this.keysCache === null) {
      await this.refreshKeysCache();
    }
    
    if (!prefix) {
      return [...this.keysCache];
    }
    
    return this.keysCache.filter(key => key.startsWith(prefix));
  }

  async refreshKeysCache() {
    try {
      const files = await readdir(this.basePath);
      const extension = this.binaryMode ? '.bin' : '.json';
      
      this.keysCache = files
        .filter(file => file.endsWith(extension))
        .map(file => this.decodeKey(file.slice(0, -extension.length)))
        .filter(key => key !== null);
    } catch (err) {
      console.error('Error refreshing keys cache:', err);
      this.keysCache = [];
    }
  }

  async getStats() {
    const keys = await this.list();
    let totalSize = 0;
    
    // Calculate total size
    for (const key of keys) {
      try {
        const filePath = this.getFilePath(key);
        if (existsSync(filePath)) {
          const { stat } = await import('fs/promises');
          const stats = await stat(filePath);
          totalSize += stats.size;
        }
      } catch (err) {
        // Ignore errors
      }
    }
    
    return {
      ...await super.getStats(),
      totalSize,
      basePath: this.basePath,
      binaryMode: this.binaryMode
    };
  }
}

