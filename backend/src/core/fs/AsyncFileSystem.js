/**
 * Async File System - Optimized async file operations with batching
 */

import { readFile, writeFile, appendFile, readdir, stat, mkdir, rm } from 'fs/promises';
import { join } from 'path';

export class AsyncFileSystem {
  constructor() {
    this.writeQueue = [];
    this.readCache = new Map();
    this.cacheMaxSize = 1000;
    this.cacheTTL = 60000; // 1 minute
  }

  /**
   * Batch read files
   */
  async batchRead(paths) {
    return Promise.all(paths.map(path => this.read(path)));
  }

  /**
   * Batch write files
   */
  async batchWrite(operations) {
    return Promise.all(operations.map(op => this.write(op.path, op.content, op.options)));
  }

  /**
   * Read file with caching
   */
  async read(path, encoding = 'utf-8') {
    // Check cache
    const cached = this.readCache.get(path);
    if (cached && Date.now() - cached.timestamp < this.cacheTTL) {
      return cached.data;
    }

    // Read from disk
    const data = await readFile(path, encoding);

    // Update cache
    if (this.readCache.size >= this.cacheMaxSize) {
      // Remove oldest entry
      const firstKey = this.readCache.keys().next().value;
      this.readCache.delete(firstKey);
    }
    this.readCache.set(path, { data, timestamp: Date.now() });

    return data;
  }

  /**
   * Write file (queued for batching)
   */
  async write(path, content, options = {}) {
    return writeFile(path, content, options);
  }

  /**
   * Append to file
   */
  async append(path, content, options = {}) {
    return appendFile(path, content, options);
  }

  /**
   * Read directory
   */
  async readdir(path, options = {}) {
    return readdir(path, options);
  }

  /**
   * Get file stats
   */
  async stat(path) {
    return stat(path);
  }

  /**
   * Create directory
   */
  async mkdir(path, options = {}) {
    return mkdir(path, { recursive: true, ...options });
  }

  /**
   * Remove file or directory
   */
  async rm(path, options = {}) {
    return rm(path, { recursive: true, force: true, ...options });
  }

  /**
   * Clear read cache
   */
  clearCache() {
    this.readCache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return {
      size: this.readCache.size,
      maxSize: this.cacheMaxSize,
      ttl: this.cacheTTL
    };
  }
}

// Singleton instance
let asyncFileSystemInstance = null;

/**
 * Get async file system instance
 */
export function getAsyncFileSystem() {
  if (!asyncFileSystemInstance) {
    asyncFileSystemInstance = new AsyncFileSystem();
  }
  return asyncFileSystemInstance;
}

