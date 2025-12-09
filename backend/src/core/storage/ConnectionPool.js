/**
 * Connection Pool for SQLite databases
 * Reuses connections to improve performance
 */

import Database from 'better-sqlite3';

export class ConnectionPool {
  constructor(maxConnections = 5) {
    this.maxConnections = maxConnections;
    this.pool = [];
    this.activeConnections = 0;
    this.dbPath = null;
    this.waitingQueue = [];
  }

  /**
   * Initialize pool with database path
   */
  initialize(dbPath) {
    this.dbPath = dbPath;
  }

  /**
   * Get a connection from the pool
   */
  async acquire() {
    // Return existing connection if available
    if (this.pool.length > 0) {
      const db = this.pool.pop();
      this.activeConnections++;
      return db;
    }

    // Create new connection if under limit
    if (this.activeConnections < this.maxConnections) {
      const db = new Database(this.dbPath);
      this.activeConnections++;
      return db;
    }

    // Wait for connection to become available
    return new Promise((resolve) => {
      this.waitingQueue.push(resolve);
    });
  }

  /**
   * Release a connection back to the pool
   */
  release(db) {
    this.activeConnections--;
    
    // If there are waiting requests, give connection to next waiter
    if (this.waitingQueue.length > 0) {
      const resolve = this.waitingQueue.shift();
      this.activeConnections++;
      resolve(db);
    } else {
      // Return to pool
      this.pool.push(db);
    }
  }

  /**
   * Close all connections
   */
  close() {
    for (const db of this.pool) {
      try {
        db.close();
      } catch (err) {
        // Ignore close errors
      }
    }
    this.pool = [];
    this.activeConnections = 0;
  }

  /**
   * Get pool statistics
   */
  getStats() {
    return {
      poolSize: this.pool.length,
      activeConnections: this.activeConnections,
      maxConnections: this.maxConnections,
      waitingRequests: this.waitingQueue.length
    };
  }
}

