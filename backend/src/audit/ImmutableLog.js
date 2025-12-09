/**
 * Immutable Log - Append-only log with SHA-256 chaining and signatures
 */

import { mkdir, appendFile, readFile, readdir, stat } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import crypto from 'crypto';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { KeyStorage } from '../crypto/KeyStorage.js';

export class ImmutableLog {
  constructor(options = {}) {
    this.logPath = options.logPath || './data/audit/immutable';
    this.storageManager = null;
    this.keyStorage = null;
    this.currentHash = null; // Chain hash
    this.segmentSize = options.segmentSize || 1000; // Entries per segment
    this.currentSegment = 0;
    this.currentSegmentEntries = 0;
    this.initialized = false;
  }

  /**
   * Initialize immutable log
   */
  async initialize() {
    await mkdir(this.logPath, { recursive: true });
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    const keystorePath = './data/keystore.json';
    this.keyStorage = new KeyStorage(keystorePath);
    await this.keyStorage.initialize();

    // Load or initialize RSA keypair for signing
    await this.ensureKeyPair();

    // Load last hash from metadata
    await this.loadMetadata();

    this.initialized = true;
    console.log('✓ Immutable log initialized');
  }

  /**
   * Ensure RSA keypair exists for signing
   */
  async ensureKeyPair() {
    const keyPairData = await this.storageManager.get('immutable:keypair');
    
    if (!keyPairData) {
      // Generate new RSA keypair
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: {
          type: 'spki',
          format: 'pem'
        },
        privateKeyEncoding: {
          type: 'pkcs8',
          format: 'pem'
        }
      });

      const keyPair = {
        publicKey,
        privateKey,
        createdAt: new Date().toISOString()
      };

      await this.storageManager.put('immutable:keypair', keyPair);
      console.log('✓ Generated RSA keypair for immutable log signing');
    }
  }

  /**
   * Get RSA keypair
   */
  async getKeyPair() {
    const keyPair = await this.storageManager.get('immutable:keypair');
    if (!keyPair) {
      throw new Error('RSA keypair not found. Initialize the log first.');
    }
    return keyPair;
  }

  /**
   * Load metadata (last hash, current segment)
   */
  async loadMetadata() {
    const metadata = await this.storageManager.get('immutable:metadata') || {
      lastHash: null,
      currentSegment: 0,
      currentSegmentEntries: 0,
      totalEntries: 0
    };

    this.currentHash = metadata.lastHash;
    this.currentSegment = metadata.currentSegment;
    this.currentSegmentEntries = metadata.currentSegmentEntries;

    // Find actual current segment by checking files
    if (this.currentSegmentEntries === 0) {
      const segments = await this.listSegments();
      if (segments.length > 0) {
        const lastSegment = segments[segments.length - 1];
        this.currentSegment = lastSegment.number;
        // Count entries in last segment
        const segmentData = await this.readSegment(lastSegment.number);
        this.currentSegmentEntries = segmentData.entries.length;
        this.currentHash = segmentData.lastHash;
      }
    }
  }

  /**
   * Save metadata
   */
  async saveMetadata() {
    await this.storageManager.put('immutable:metadata', {
      lastHash: this.currentHash,
      currentSegment: this.currentSegment,
      currentSegmentEntries: this.currentSegmentEntries,
      totalEntries: await this.getTotalEntries()
    });
  }

  /**
   * Append entry to immutable log
   */
  async append(entry, tenant = 'default') {
    if (!this.initialized) {
      await this.initialize();
    }

    // Check if tenant has immutable logging enabled
    const tenantConfig = await this.storageManager.get(`tenant:${tenant}:config`) || {};
    if (tenantConfig.immutableLogging === false) {
      // If immutable logging is disabled, just return without appending
      return { success: false, reason: 'Immutable logging disabled for tenant' };
    }

    // Create log entry
    const timestamp = Date.now();
    const entryData = {
      timestamp,
      tenant,
      entry,
      previousHash: this.currentHash
    };

    // Calculate hash of entry
    const entryHash = this.calculateHash(entryData);
    
    // Update chain hash
    this.currentHash = entryHash;

    // Sign entry
    const keyPair = await this.getKeyPair();
    const signature = this.signData(entryData, keyPair.privateKey);

    // Create full log entry
    const logEntry = {
      ...entryData,
      hash: entryHash,
      signature,
      sequence: await this.getTotalEntries() + 1
    };

    // Check if we need a new segment
    if (this.currentSegmentEntries >= this.segmentSize) {
      this.currentSegment++;
      this.currentSegmentEntries = 0;
    }

    // Write to current segment file
    const segmentFile = this.getSegmentFile(this.currentSegment);
    const logLine = JSON.stringify(logEntry) + '\n';
    await appendFile(segmentFile, logLine, 'utf-8');

    this.currentSegmentEntries++;
    await this.saveMetadata();

    return {
      success: true,
      sequence: logEntry.sequence,
      hash: entryHash,
      segment: this.currentSegment
    };
  }

  /**
   * Calculate SHA-256 hash
   */
  calculateHash(data) {
    const dataString = JSON.stringify(data);
    return crypto.createHash('sha256').update(dataString).digest('hex');
  }

  /**
   * Sign data with RSA private key
   */
  signData(data, privateKey) {
    const dataString = JSON.stringify(data);
    const sign = crypto.createSign('RSA-SHA256');
    sign.update(dataString);
    return sign.sign(privateKey, 'base64');
  }

  /**
   * Verify signature with RSA public key
   */
  verifySignature(data, signature, publicKey) {
    try {
      const dataString = JSON.stringify(data);
      const verify = crypto.createVerify('RSA-SHA256');
      verify.update(dataString);
      return verify.verify(publicKey, signature, 'base64');
    } catch (err) {
      return false;
    }
  }

  /**
   * Get segment file path
   */
  getSegmentFile(segmentNumber) {
    return join(this.logPath, `segment-${segmentNumber.toString().padStart(6, '0')}.log`);
  }

  /**
   * Read segment
   */
  async readSegment(segmentNumber) {
    const segmentFile = this.getSegmentFile(segmentNumber);
    
    if (!existsSync(segmentFile)) {
      return { segment: segmentNumber, entries: [], lastHash: null };
    }

    const content = await readFile(segmentFile, 'utf-8');
    const lines = content.split('\n').filter(Boolean);
    const entries = [];

    let previousHash = null;
    for (const line of lines) {
      try {
        const entry = JSON.parse(line);
        entries.push(entry);
        previousHash = entry.hash;
      } catch (err) {
        console.warn(`Failed to parse log entry in segment ${segmentNumber}:`, err);
      }
    }

    return {
      segment: segmentNumber,
      entries,
      lastHash: previousHash
    };
  }

  /**
   * List all segments
   */
  async listSegments() {
    if (!existsSync(this.logPath)) {
      return [];
    }

    const files = await readdir(this.logPath);
    const segments = [];

    for (const file of files) {
      if (file.startsWith('segment-') && file.endsWith('.log')) {
        const segmentNumber = parseInt(file.replace('segment-', '').replace('.log', ''));
        const segmentFile = join(this.logPath, file);
        const stats = await stat(segmentFile);
        
        segments.push({
          number: segmentNumber,
          file: file,
          path: segmentFile,
          size: stats.size,
          modified: stats.mtime
        });
      }
    }

    segments.sort((a, b) => a.number - b.number);
    return segments;
  }

  /**
   * Get total entries count
   */
  async getTotalEntries() {
    const segments = await this.listSegments();
    let total = 0;

    for (const segment of segments) {
      const segmentData = await this.readSegment(segment.number);
      total += segmentData.entries.length;
    }

    return total;
  }

  /**
   * Verify log integrity
   */
  async verify(segmentNumber = null) {
    const keyPair = await this.getKeyPair();
    const results = {
      valid: true,
      errors: [],
      verifiedEntries: 0,
      tamperedEntries: []
    };

    const segments = segmentNumber !== null 
      ? [{ number: segmentNumber }]
      : await this.listSegments();

    let previousHash = null;

    for (const segmentInfo of segments) {
      const segmentData = await this.readSegment(segmentInfo.number);

      for (let i = 0; i < segmentData.entries.length; i++) {
        const entry = segmentData.entries[i];

        // Verify signature
        const signatureValid = this.verifySignature(
          {
            timestamp: entry.timestamp,
            tenant: entry.tenant,
            entry: entry.entry,
            previousHash: entry.previousHash
          },
          entry.signature,
          keyPair.publicKey
        );

        if (!signatureValid) {
          results.valid = false;
          results.errors.push({
            segment: segmentInfo.number,
            sequence: entry.sequence,
            error: 'Invalid signature'
          });
          results.tamperedEntries.push({
            segment: segmentInfo.number,
            sequence: entry.sequence,
            entry
          });
          continue;
        }

        // Verify hash chain
        const entryData = {
          timestamp: entry.timestamp,
          tenant: entry.tenant,
          entry: entry.entry,
          previousHash: entry.previousHash
        };
        const calculatedHash = this.calculateHash(entryData);

        if (calculatedHash !== entry.hash) {
          results.valid = false;
          results.errors.push({
            segment: segmentInfo.number,
            sequence: entry.sequence,
            error: 'Hash mismatch'
          });
          results.tamperedEntries.push({
            segment: segmentInfo.number,
            sequence: entry.sequence,
            entry
          });
          continue;
        }

        // Verify chain continuity
        if (entry.previousHash !== previousHash) {
          results.valid = false;
          results.errors.push({
            segment: segmentInfo.number,
            sequence: entry.sequence,
            error: 'Chain break - previous hash mismatch'
          });
          results.tamperedEntries.push({
            segment: segmentInfo.number,
            sequence: entry.sequence,
            entry
          });
          continue;
        }

        previousHash = entry.hash;
        results.verifiedEntries++;
      }
    }

    return results;
  }

  /**
   * Get entries for tenant
   */
  async getEntriesForTenant(tenant, limit = 100, offset = 0) {
    const segments = await this.listSegments();
    const entries = [];

    // Read segments in reverse order (newest first)
    for (let i = segments.length - 1; i >= 0 && entries.length < limit + offset; i--) {
      const segmentData = await this.readSegment(segments[i].number);
      
      for (let j = segmentData.entries.length - 1; j >= 0 && entries.length < limit + offset; j--) {
        const entry = segmentData.entries[j];
        if (entry.tenant === tenant) {
          entries.push(entry);
        }
      }
    }

    return entries.slice(offset, offset + limit);
  }

  /**
   * Set tenant immutable logging
   */
  async setTenantImmutable(tenant, enabled) {
    const tenantConfig = await this.storageManager.get(`tenant:${tenant}:config`) || {};
    tenantConfig.immutableLogging = enabled;
    await this.storageManager.put(`tenant:${tenant}:config`, tenantConfig);
    return { success: true, tenant, immutableLogging: enabled };
  }

  /**
   * Get tenant immutable logging status
   */
  async getTenantImmutable(tenant) {
    const tenantConfig = await this.storageManager.get(`tenant:${tenant}:config`) || {};
    return tenantConfig.immutableLogging !== false; // Default to true
  }
}

// Singleton instance
let immutableLogInstance = null;

/**
 * Get immutable log instance
 */
export function getImmutableLog() {
  if (!immutableLogInstance) {
    immutableLogInstance = new ImmutableLog();
  }
  return immutableLogInstance;
}

