/**
 * Offline Telemetry Collector
 * Collects telemetry data offline and securely uploads in batches when connectivity resumes
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { AESEncryption } from '../crypto/AESEncryption.js';
import { getKMSEdge } from '../crypto/kms-edge.js';
import { mkdir, readdir, stat } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

export class OfflineTelemetryCollector extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.kmsEdge = null;
    this.config = {
      bufferPath: config.bufferPath || './data/telemetry/buffer',
      maxBufferSize: config.maxBufferSize || 100 * 1024 * 1024, // 100MB
      maxItems: config.maxItems || 10000,
      retentionDays: config.retentionDays || 30,
      batchSize: config.batchSize || 100,
      uploadEndpoint: config.uploadEndpoint || '/api/telemetry/upload',
      encryptionKeyId: config.encryptionKeyId || 'telemetry-encryption-key',
      ...config
    };
    
    this.buffer = [];
    this.archived = new Set(); // IDs of uploaded items
    this.initialized = false;
    this.uploadInProgress = false;
  }

  /**
   * Initialize offline telemetry collector
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Initialize KMS for encryption
    this.kmsEdge = getKMSEdge({
      hardwareBacked: false,
      fipsMode: false
    });
    await this.kmsEdge.initialize();

    // Ensure encryption key exists
    try {
      await this.kmsEdge.getKey(this.config.encryptionKeyId);
    } catch (err) {
      await this.kmsEdge.generateKey(this.config.encryptionKeyId, {
        algorithm: 'AES-256'
      });
    }

    // Ensure buffer directory exists
    await mkdir(this.config.bufferPath, { recursive: true });

    // Load existing buffer
    await this.loadBuffer();

    // Cleanup old items
    await this.cleanupOldItems();

    this.initialized = true;
    console.log('✓ Offline telemetry collector initialized');
  }

  /**
   * Collect telemetry data
   */
  async collect(telemetryData, metadata = {}) {
    await this.initialize();

    // Check buffer limits
    if (this.buffer.length >= this.config.maxItems) {
      // Remove oldest items
      const toRemove = this.buffer.length - this.config.maxItems + 1;
      this.buffer.splice(0, toRemove);
      this.emit('buffer-overflow', { removed: toRemove });
    }

    // Create telemetry record
    const record = {
      id: this.generateRecordId(),
      timestamp: new Date().toISOString(),
      data: telemetryData,
      metadata: {
        source: metadata.source || 'unknown',
        version: metadata.version || '1.0.0',
        ...metadata
      },
      uploaded: false,
      uploadedAt: null
    };

    // Encrypt record
    const encrypted = await this.encryptRecord(record);

    // Store encrypted record
    await this.storeRecord(record.id, encrypted);

    // Add to buffer
    this.buffer.push(record);

    this.emit('telemetry-collected', { recordId: record.id });

    return record.id;
  }

  /**
   * Encrypt telemetry record
   */
  async encryptRecord(record) {
    const data = JSON.stringify(record);
    const { key } = await this.kmsEdge.getKey(this.config.encryptionKeyId);
    
    const encrypted = await this.kmsEdge.encrypt(this.config.encryptionKeyId, data);
    return encrypted;
  }

  /**
   * Decrypt telemetry record
   */
  async decryptRecord(encrypted) {
    const { key } = await this.kmsEdge.getKey(this.config.encryptionKeyId);
    const decrypted = await this.kmsEdge.decrypt(this.config.encryptionKeyId, encrypted);
    return JSON.parse(decrypted);
  }

  /**
   * Store encrypted record to disk
   */
  async storeRecord(recordId, encrypted) {
    const recordPath = join(this.config.bufferPath, `${recordId}.json`);
    await this.storageManager.put(`telemetry:buffer:${recordId}`, {
      id: recordId,
      encrypted,
      storedAt: new Date().toISOString()
    });
  }

  /**
   * Load buffer from storage
   */
  async loadBuffer() {
    try {
      // Load all buffered records
      const keys = await this.storageManager.list('telemetry:buffer:');
      
      for (const key of keys) {
        const stored = await this.storageManager.get(key);
        if (stored) {
          try {
            const record = await this.decryptRecord(stored.encrypted);
            if (!record.uploaded) {
              this.buffer.push(record);
            } else {
              this.archived.add(record.id);
            }
          } catch (err) {
            console.warn(`Failed to load record ${stored.id}:`, err.message);
          }
        }
      }

      // Sort by timestamp
      this.buffer.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

      console.log(`Loaded ${this.buffer.length} telemetry records from buffer`);
    } catch (err) {
      console.warn('Failed to load buffer:', err.message);
    }
  }

  /**
   * Flush telemetry to server
   */
  async flush(options = {}) {
    await this.initialize();

    if (this.uploadInProgress) {
      throw new Error('Upload already in progress');
    }

    this.uploadInProgress = true;

    try {
      // Get records to upload (not yet uploaded)
      const recordsToUpload = this.buffer.filter(r => !r.uploaded && !this.archived.has(r.id));

      if (recordsToUpload.length === 0) {
        console.log('No telemetry records to upload');
        return { uploaded: 0, failed: 0 };
      }

      // Upload in batches
      const batchSize = options.batchSize || this.config.batchSize;
      let uploaded = 0;
      let failed = 0;

      for (let i = 0; i < recordsToUpload.length; i += batchSize) {
        const batch = recordsToUpload.slice(i, i + batchSize);
        
        try {
          await this.uploadBatch(batch);
          uploaded += batch.length;

          // Mark as uploaded
          for (const record of batch) {
            record.uploaded = true;
            record.uploadedAt = new Date().toISOString();
            this.archived.add(record.id);
            
            // Update stored record
            const encrypted = await this.encryptRecord(record);
            await this.storeRecord(record.id, encrypted);
          }

          this.emit('batch-uploaded', { batchSize: batch.length, totalUploaded: uploaded });
        } catch (err) {
          console.error(`Failed to upload batch: ${err.message}`);
          failed += batch.length;
          this.emit('batch-upload-failed', { batch, error: err.message });
        }
      }

      // Remove uploaded items from buffer
      this.buffer = this.buffer.filter(r => !r.uploaded);

      // Cleanup archived items
      await this.cleanupArchivedItems();

      console.log(`✓ Flushed telemetry: ${uploaded} uploaded, ${failed} failed`);

      return { uploaded, failed, total: recordsToUpload.length };
    } finally {
      this.uploadInProgress = false;
    }
  }

  /**
   * Upload batch to server
   */
  async uploadBatch(batch) {
    // Decrypt records for upload
    const decryptedBatch = [];
    for (const record of batch) {
      try {
        const stored = await this.storageManager.get(`telemetry:buffer:${record.id}`);
        if (stored) {
          const decrypted = await this.decryptRecord(stored.encrypted);
          decryptedBatch.push(decrypted);
        }
      } catch (err) {
        console.warn(`Failed to decrypt record ${record.id}:`, err.message);
      }
    }

    // Upload to server
    // In production, would use actual HTTP client
    // For now, simulate upload
    if (this.config.uploadEndpoint) {
      // Simulate upload (would use fetch or http client)
      await this.simulateUpload(decryptedBatch);
    }

    return decryptedBatch.length;
  }

  /**
   * Simulate upload (for testing/development)
   */
  async simulateUpload(batch) {
    // In production, would make actual HTTP request
    return new Promise((resolve) => {
      setTimeout(() => {
        this.emit('upload-simulated', { batchSize: batch.length });
        resolve();
      }, 100);
    });
  }

  /**
   * Cleanup old items based on retention policy
   */
  async cleanupOldItems() {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - this.config.retentionDays);

    const toRemove = [];
    for (const record of this.buffer) {
      const recordDate = new Date(record.timestamp);
      if (recordDate < cutoffDate && record.uploaded) {
        toRemove.push(record.id);
      }
    }

    for (const recordId of toRemove) {
      await this.storageManager.delete(`telemetry:buffer:${recordId}`);
      this.buffer = this.buffer.filter(r => r.id !== recordId);
      this.archived.delete(recordId);
    }

    if (toRemove.length > 0) {
      console.log(`Cleaned up ${toRemove.length} old telemetry records`);
      this.emit('items-cleaned', { count: toRemove.length });
    }
  }

  /**
   * Cleanup archived items
   */
  async cleanupArchivedItems() {
    const archivedIds = Array.from(this.archived);
    
    for (const recordId of archivedIds) {
      // Keep archived items for a grace period (7 days)
      const stored = await this.storageManager.get(`telemetry:buffer:${recordId}`);
      if (stored) {
        try {
          const record = await this.decryptRecord(stored.encrypted);
          if (record.uploaded && record.uploadedAt) {
            const uploadedDate = new Date(record.uploadedAt);
            const gracePeriod = 7 * 24 * 60 * 60 * 1000; // 7 days
            if (Date.now() - uploadedDate.getTime() > gracePeriod) {
              await this.storageManager.delete(`telemetry:buffer:${recordId}`);
              this.archived.delete(recordId);
            }
          }
        } catch (err) {
          // If decryption fails, remove it
          await this.storageManager.delete(`telemetry:buffer:${recordId}`);
          this.archived.delete(recordId);
        }
      }
    }
  }

  /**
   * Get telemetry statistics
   */
  getStats() {
    return {
      bufferSize: this.buffer.length,
      archivedCount: this.archived.size,
      pendingUpload: this.buffer.filter(r => !r.uploaded).length,
      uploadedCount: this.buffer.filter(r => r.uploaded).length,
      maxBufferSize: this.config.maxBufferSize,
      maxItems: this.config.maxItems,
      retentionDays: this.config.retentionDays
    };
  }

  /**
   * Generate unique record ID
   */
  generateRecordId() {
    return `telemetry-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Check if online (connectivity check)
   */
  async isOnline() {
    // Simple connectivity check
    try {
      // In production, would ping actual endpoint
      return true; // Simulated
    } catch (err) {
      return false;
    }
  }

  /**
   * Auto-flush when connectivity resumes
   */
  async startAutoFlush() {
    setInterval(async () => {
      if (await this.isOnline() && this.buffer.length > 0) {
        try {
          await this.flush();
        } catch (err) {
          console.error('Auto-flush failed:', err.message);
        }
      }
    }, 60000); // Check every minute
  }
}

// Singleton instance
let offlineCollectorInstance = null;

export function getOfflineTelemetryCollector(config = {}) {
  if (!offlineCollectorInstance) {
    offlineCollectorInstance = new OfflineTelemetryCollector(config);
  }
  return offlineCollectorInstance;
}

