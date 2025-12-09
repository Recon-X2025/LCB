/**
 * Storage Abstraction Layer
 * Supports multiple storage adapters (local-file, sqlite)
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import { existsSync } from 'fs';
// Lazy import SQLite to allow fallback
let Database = null;
try {
  Database = (await import('better-sqlite3')).default;
} catch (err) {
  // SQLite not available, will use fallback
  console.warn('better-sqlite3 not available, will use local-file storage fallback');
}
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Base Storage Adapter Interface
 */
class StorageAdapter {
  async get(key) {
    throw new Error('get() must be implemented by adapter');
  }
  
  async set(key, value) {
    throw new Error('set() must be implemented by adapter');
  }
  
  async delete(key) {
    throw new Error('delete() must be implemented by adapter');
  }
  
  async has(key) {
    throw new Error('has() must be implemented by adapter');
  }
  
  async clear() {
    throw new Error('clear() must be implemented by adapter');
  }
}

/**
 * Local File Storage Adapter
 */
class LocalFileAdapter extends StorageAdapter {
  constructor(options = {}) {
    super();
    this.basePath = options.basePath || join(__dirname, '../../data');
    this.ensureDataDir();
  }
  
  async ensureDataDir() {
    if (!existsSync(this.basePath)) {
      await mkdir(this.basePath, { recursive: true });
    }
  }
  
  getFilePath(key) {
    return join(this.basePath, `${key}.json`);
  }
  
  async get(key) {
    const filePath = this.getFilePath(key);
    
    if (!existsSync(filePath)) {
      return null;
    }
    
    try {
      const content = await readFile(filePath, 'utf-8');
      return JSON.parse(content);
    } catch (err) {
      console.error(`Error reading ${key}:`, err);
      return null;
    }
  }
  
  async set(key, value) {
    const filePath = this.getFilePath(key);
    await this.ensureDataDir();
    
    try {
      await writeFile(filePath, JSON.stringify(value, null, 2), 'utf-8');
      return true;
    } catch (err) {
      console.error(`Error writing ${key}:`, err);
      throw err;
    }
  }
  
  async delete(key) {
    const filePath = this.getFilePath(key);
    
    if (existsSync(filePath)) {
      const { unlink } = await import('fs/promises');
      await unlink(filePath);
      return true;
    }
    
    return false;
  }
  
  async has(key) {
    const filePath = this.getFilePath(key);
    return existsSync(filePath);
  }
  
  async clear() {
    const { readdir, unlink } = await import('fs/promises');
    const files = await readdir(this.basePath);
    
    for (const file of files) {
      if (file.endsWith('.json')) {
        await unlink(join(this.basePath, file));
      }
    }
    
    return true;
  }
}

/**
 * SQLite Storage Adapter
 */
class SqliteAdapter extends StorageAdapter {
  constructor(options = {}) {
    super();
    if (!Database) {
      throw new Error('SQLite not available');
    }
    const dbPath = options.dbPath || join(__dirname, '../../data/storage.db');
    try {
      this.db = new Database(dbPath);
      this.init();
    } catch (err) {
      // If SQLite fails, throw error so caller can fallback
      throw new Error(`SQLite initialization failed: ${err.message}`);
    }
  }
  
  init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS storage (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);
  }
  
  async get(key) {
    const row = this.db.prepare('SELECT value FROM storage WHERE key = ?').get(key);
    
    if (!row) {
      return null;
    }
    
    try {
      return JSON.parse(row.value);
    } catch (err) {
      console.error(`Error parsing value for ${key}:`, err);
      return null;
    }
  }
  
  async set(key, value) {
    const stmt = this.db.prepare('INSERT OR REPLACE INTO storage (key, value) VALUES (?, ?)');
    stmt.run(key, JSON.stringify(value));
    return true;
  }
  
  async delete(key) {
    const stmt = this.db.prepare('DELETE FROM storage WHERE key = ?');
    const result = stmt.run(key);
    return result.changes > 0;
  }
  
  async has(key) {
    const row = this.db.prepare('SELECT 1 FROM storage WHERE key = ?').get(key);
    return !!row;
  }
  
  async clear() {
    this.db.prepare('DELETE FROM storage').run();
    return true;
  }
  
  close() {
    this.db.close();
  }
}

/**
 * Storage Manager
 */
class Storage {
  constructor(adapter = 'local-file', options = {}) {
    this.adapter = this.createAdapter(adapter, options);
  }
  
  createAdapter(type, options) {
    switch (type) {
      case 'local-file':
        return new LocalFileAdapter(options);
      case 'sqlite':
        try {
          return new SqliteAdapter(options);
        } catch (err) {
          // Fallback to local-file if SQLite fails
          console.warn(`SQLite adapter failed (${err.message}), falling back to local-file`);
          return new LocalFileAdapter(options);
        }
      default:
        throw new Error(`Unknown storage adapter type: ${type}`);
    }
  }
  
  async get(key) {
    return this.adapter.get(key);
  }
  
  async set(key, value) {
    return this.adapter.set(key, value);
  }
  
  async delete(key) {
    return this.adapter.delete(key);
  }
  
  async has(key) {
    return this.adapter.has(key);
  }
  
  async clear() {
    return this.adapter.clear();
  }
}

/**
 * Create a storage instance
 */
export function createStorage(adapter = 'local-file', options = {}) {
  return new Storage(adapter, options);
}

/**
 * Default storage instance
 */
export const storage = createStorage('local-file');

