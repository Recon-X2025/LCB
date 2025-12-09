/**
 * Audit Logger - Records authentication and security events
 */

import { appendFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class AuditLogger {
  constructor() {
    this.auditLogPath = './data/audit.log';
    this.storageManager = null;
    this.initialized = false;
  }

  /**
   * Initialize audit logger
   */
  async initialize() {
    if (this.initialized) return;

    // Ensure data directory exists
    await mkdir('./data', { recursive: true });

    // Get storage manager for persistent storage
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    this.initialized = true;
    console.log('✓ Audit logger initialized');
  }

  /**
   * Log an audit event
   */
  async log(eventData) {
    if (!this.initialized) {
      await this.initialize();
    }

    const {
      event,
      userId = null,
      username = null,
      ip = null,
      userAgent = null,
      provider = null,
      external_id = null,
      success = true,
      error = null,
      metadata = {}
    } = eventData;

    const auditEntry = {
      timestamp: new Date().toISOString(),
      event,
      userId,
      username,
      ip,
      userAgent,
      provider,
      external_id,
      success,
      error,
      metadata
    };

    // Write to log file
    const logLine = JSON.stringify(auditEntry) + '\n';
    try {
      await appendFile(this.auditLogPath, logLine, 'utf-8');
    } catch (err) {
      console.error('Failed to write to audit log file:', err);
    }

    // Store in storage engine (for querying)
    try {
      const auditKey = `audit:${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      await this.storageManager.put(auditKey, auditEntry);
    } catch (err) {
      console.error('Failed to store audit entry in storage:', err);
    }

    // Write to immutable log if available
    try {
      const { getImmutableLog } = await import('./ImmutableLog.js');
      const immutableLog = getImmutableLog();
      if (immutableLog.initialized) {
        const tenant = metadata.tenant || 'default';
        await immutableLog.append(auditEntry, tenant);
      }
    } catch (err) {
      // Immutable log not available or error - continue without failing
      console.debug('Immutable log not available:', err.message);
    }

    return auditEntry;
  }

  /**
   * Query audit logs
   */
  async query(filters = {}) {
    if (!this.initialized) {
      await this.initialize();
    }

    const {
      event = null,
      userId = null,
      username = null,
      provider = null,
      success = null,
      startTime = null,
      endTime = null,
      limit = 100
    } = filters;

    // Get all audit entries from storage
    const allKeys = await this.storageManager.list('audit:');
    const entries = [];

    for (const key of allKeys.slice(0, limit * 2)) { // Get more than limit for filtering
      try {
        const entry = await this.storageManager.get(key);
        if (!entry) continue;

        // Apply filters
        if (event && entry.event !== event) continue;
        if (userId && entry.userId !== userId) continue;
        if (username && entry.username !== username) continue;
        if (provider && entry.provider !== provider) continue;
        if (success !== null && entry.success !== success) continue;
        if (startTime && new Date(entry.timestamp) < new Date(startTime)) continue;
        if (endTime && new Date(entry.timestamp) > new Date(endTime)) continue;

        entries.push(entry);
      } catch (err) {
        // Skip invalid entries
        continue;
      }
    }

    // Sort by timestamp (newest first) and limit
    entries.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return entries.slice(0, limit);
  }
}

// Singleton instance
let auditLoggerInstance = null;

/**
 * Get audit logger instance
 */
export function getAuditLogger() {
  if (!auditLoggerInstance) {
    auditLoggerInstance = new AuditLogger();
  }
  return auditLoggerInstance;
}

