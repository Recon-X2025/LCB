import { IStorageEngine } from './IStorageEngine.js';
import Database from 'better-sqlite3';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ConnectionPool } from './ConnectionPool.js';
import { mkdir } from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * SQLite-Backed Key-Value Storage Engine
 * Uses SQLite for persistent storage with connection pooling
 */
export class LocalSQLiteEngine extends IStorageEngine {
  constructor() {
    super();
    this.db = null;
    this.dbPath = null;
    this.connectionPool = null;
    this.usePooling = true;
  }

  async initialize(config = {}) {
    // Default to data directory
    this.dbPath = config.dbPath || join(__dirname, '../../../data/storage.db');
    
    // Ensure the database directory exists before either the pool or primary connection opens it.
    await mkdir(dirname(this.dbPath), { recursive: true });

    // Initialize connection pool if enabled
    if (this.usePooling && config.poolSize !== 0) {
      this.connectionPool = new ConnectionPool(config.poolSize || 5);
      this.connectionPool.initialize(this.dbPath);
    }
    
    // Open primary database connection
    this.db = new Database(this.dbPath);
    
    // Enable WAL mode for better concurrency
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.pragma('cache_size = -64000'); // 64MB cache
    
    // Initialize schema
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS kv_store (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        created_at INTEGER DEFAULT (strftime('%s', 'now')),
        updated_at INTEGER DEFAULT (strftime('%s', 'now'))
      );
      
      CREATE INDEX IF NOT EXISTS idx_key_prefix ON kv_store(key);
    `);
    
    // Prepare statements for better performance
    this.putStmt = this.db.prepare('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, strftime(\'%s\', \'now\'))');
    this.getStmt = this.db.prepare('SELECT value FROM kv_store WHERE key = ?');
    this.deleteStmt = this.db.prepare('DELETE FROM kv_store WHERE key = ?');
    this.hasStmt = this.db.prepare('SELECT 1 FROM kv_store WHERE key = ? LIMIT 1');
    this.listStmt = this.db.prepare('SELECT key FROM kv_store WHERE key LIKE ? ORDER BY key');
    this.countStmt = this.db.prepare('SELECT COUNT(*) as count FROM kv_store');
    this.sizeStmt = this.db.prepare('SELECT SUM(LENGTH(value)) as size FROM kv_store');
    
    // Prepare batch statements
    this.batchPutStmt = this.db.transaction((items) => {
      const stmt = this.db.prepare('INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES (?, ?, strftime(\'%s\', \'now\'))');
      for (const item of items) {
        stmt.run(item.key, JSON.stringify(item.value));
      }
    });
    
    this.batchDeleteStmt = this.db.transaction((keys) => {
      const stmt = this.db.prepare('DELETE FROM kv_store WHERE key = ?');
      for (const key of keys) {
        stmt.run(key);
      }
    });
    
    console.log(`✓ LocalSQLiteEngine initialized at: ${this.dbPath}${this.connectionPool ? ' (with connection pooling)' : ''}`);
  }

  async put(key, value) {
    try {
      const serialized = JSON.stringify(value);
      this.putStmt.run(key, serialized);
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
    this.batchPutStmt(items);
    return true;
  }

  async batchDelete(keys) {
    if (!Array.isArray(keys)) {
      throw new TypeError('batchDelete expects an array of keys');
    }
    this.batchDeleteStmt(keys);
    return true;
  }

  async get(key) {
    try {
      const row = this.getStmt.get(key);
      if (!row) {
        return null;
      }
      return JSON.parse(row.value);
    } catch (err) {
      console.error(`Error reading key ${key}:`, err);
      return null;
    }
  }

  async delete(key) {
    try {
      const result = this.deleteStmt.run(key);
      return result.changes > 0;
    } catch (err) {
      console.error(`Error deleting key ${key}:`, err);
      return false;
    }
  }

  async list(prefix = '') {
    try {
      const pattern = prefix ? `${prefix}%` : '%';
      const rows = this.listStmt.all(pattern);
      return rows.map(row => row.key);
    } catch (err) {
      console.error('Error listing keys:', err);
      return [];
    }
  }

  async has(key) {
    try {
      const row = this.hasStmt.get(key);
      return !!row;
    } catch (err) {
      return false;
    }
  }

  async getStats() {
    try {
      const countRow = this.countStmt.get();
      const sizeRow = this.sizeStmt.get();
      
      return {
        ...await super.getStats(),
        totalSize: sizeRow.size || 0,
        dbPath: this.dbPath,
        totalKeys: countRow.count
      };
    } catch (err) {
      console.error('Error getting stats:', err);
      return {
        ...await super.getStats(),
        totalSize: 0,
        dbPath: this.dbPath
      };
    }
  }

  async close() {
    if (this.connectionPool) {
      this.connectionPool.close();
      this.connectionPool = null;
    }
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

