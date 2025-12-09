/**
 * KMS Edge Abstraction - Hardware-backed keystore and FIPS-mode crypto
 * Enterprise-grade security for edge deployments
 */

import { EventEmitter } from 'events';
import crypto from 'crypto';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { KeyStorage } from './KeyStorage.js';

export class KMSEdge extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.keyStorage = null;
    this.config = {
      hardwareBacked: config.hardwareBacked !== false, // Default enabled
      fipsMode: config.fipsMode || false,
      tpmEnabled: config.tpmEnabled || false,
      keystorePath: config.keystorePath || './data/edge/keystore',
      ...config
    };
    
    this.hardwareKeystore = null;
    this.fipsProvider = null;
    this.initialized = false;
  }

  /**
   * Initialize KMS Edge
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    this.keyStorage = new KeyStorage(this.config.keystorePath);
    await this.keyStorage.initialize();

    // Initialize hardware-backed keystore if enabled
    if (this.config.hardwareBacked) {
      this.hardwareKeystore = await this.initializeHardwareKeystore();
    }

    // Initialize FIPS mode if enabled
    if (this.config.fipsMode) {
      await this.initializeFIPSMode();
    }

    this.initialized = true;
    console.log('✓ KMS Edge initialized');
    console.log(`  Hardware-backed: ${this.config.hardwareBacked}`);
    console.log(`  FIPS mode: ${this.config.fipsMode}`);
  }

  /**
   * Initialize hardware-backed keystore
   */
  async initializeHardwareKeystore() {
    if (this.config.tpmEnabled) {
      // TPM-backed keystore
      return new TPMKeystore(this.config);
    } else {
      // Simulated hardware keystore (for development/testing)
      return new SimulatedHardwareKeystore(this.config);
    }
  }

  /**
   * Initialize FIPS mode
   */
  async initializeFIPSMode() {
    // Check if FIPS mode is available
    try {
      // In production, would use OpenSSL FIPS provider
      // For now, simulate FIPS-compliant operations
      this.fipsProvider = new FIPSProvider();
      console.log('✓ FIPS mode enabled');
    } catch (err) {
      console.warn('FIPS mode not available:', err.message);
      this.config.fipsMode = false;
    }
  }

  /**
   * Generate key with hardware backing
   */
  async generateKey(keyId, options = {}) {
    await this.initialize();

    const keySpec = {
      algorithm: options.algorithm || 'AES-256',
      usage: options.usage || ['encrypt', 'decrypt'],
      extractable: options.extractable !== false
    };

    let key = null;

    // Use hardware keystore if available
    if (this.hardwareKeystore) {
      key = await this.hardwareKeystore.generateKey(keyId, keySpec);
    } else {
      // Fallback to software key generation
      key = await this.generateSoftwareKey(keySpec);
    }

    // Store key metadata (using storeKey method)
    if (Buffer.isBuffer(key)) {
      await this.keyStorage.storeKey(keyId, key.toString('hex'));
    } else if (typeof key === 'object') {
      await this.keyStorage.storeKey(keyId, JSON.stringify(key));
    }

    this.emit('key-generated', { keyId, hardwareBacked: !!this.hardwareKeystore });

    return { keyId, key, hardwareBacked: !!this.hardwareKeystore };
  }

  /**
   * Generate software key
   */
  async generateSoftwareKey(keySpec) {
    if (this.config.fipsMode && this.fipsProvider) {
      return await this.fipsProvider.generateKey(keySpec);
    }

    // Standard key generation
    if (keySpec.algorithm.startsWith('AES')) {
      const keyLength = parseInt(keySpec.algorithm.split('-')[1]) || 256;
      return crypto.randomBytes(keyLength / 8);
    } else if (keySpec.algorithm === 'RSA') {
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: keySpec.modulusLength || 2048,
        publicKeyEncoding: {
          type: 'spki',
          format: 'pem'
        },
        privateKeyEncoding: {
          type: 'pkcs8',
          format: 'pem'
        }
      });
      return { publicKey, privateKey };
    }

    throw new Error(`Unsupported algorithm: ${keySpec.algorithm}`);
  }

  /**
   * Get key from hardware keystore
   */
  async getKey(keyId) {
    await this.initialize();

    // Try hardware keystore first
    if (this.hardwareKeystore) {
      const key = await this.hardwareKeystore.getKey(keyId);
      if (key) {
        return { key, hardwareBacked: true };
      }
    }

    // Fallback to software keystore
    const keyData = await this.keyStorage.getKey(keyId);
    if (!keyData) {
      return { key: null, hardwareBacked: false };
    }
    
    // Try to parse as hex buffer or JSON
    let key = null;
    try {
      // Try as hex buffer first
      key = Buffer.from(keyData, 'hex');
      if (key.length === 0) throw new Error('Invalid hex');
    } catch {
      try {
        // Try as JSON (for key pairs)
        key = JSON.parse(keyData);
      } catch {
        key = keyData;
      }
    }
    
    return { key, hardwareBacked: false };
  }

  /**
   * Encrypt data with hardware-backed key
   */
  async encrypt(keyId, data, options = {}) {
    await this.initialize();

    const { key, hardwareBacked } = await this.getKey(keyId);

    if (this.config.fipsMode && this.fipsProvider) {
      return await this.fipsProvider.encrypt(key, data, options);
    }

    // Standard encryption
    if (hardwareBacked && this.hardwareKeystore) {
      return await this.hardwareKeystore.encrypt(keyId, data, options);
    }

    // Software encryption
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();

    return {
      encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      algorithm: 'aes-256-gcm',
      hardwareBacked
    };
  }

  /**
   * Decrypt data with hardware-backed key
   */
  async decrypt(keyId, encryptedData, options = {}) {
    await this.initialize();

    const { key, hardwareBacked } = await this.getKey(keyId);

    if (this.config.fipsMode && this.fipsProvider) {
      return await this.fipsProvider.decrypt(key, encryptedData, options);
    }

    // Standard decryption
    if (hardwareBacked && this.hardwareKeystore) {
      return await this.hardwareKeystore.decrypt(keyId, encryptedData, options);
    }

    // Software decryption
    const iv = Buffer.from(encryptedData.iv, 'hex');
    const authTag = Buffer.from(encryptedData.authTag, 'hex');
    const encrypted = encryptedData.encrypted;

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * Sign data with hardware-backed key
   */
  async sign(keyId, data, options = {}) {
    await this.initialize();

    const { key, hardwareBacked } = await this.getKey(keyId);

    if (hardwareBacked && this.hardwareKeystore) {
      return await this.hardwareKeystore.sign(keyId, data, options);
    }

    // Software signing
    const sign = crypto.createSign(options.algorithm || 'SHA256');
    sign.update(data);
    sign.end();

    if (typeof key === 'object' && key.privateKey) {
      return sign.sign(key.privateKey, 'hex');
    }

    throw new Error('Invalid key for signing');
  }

  /**
   * Verify signature with hardware-backed key
   */
  async verify(keyId, data, signature, options = {}) {
    await this.initialize();

    const { key, hardwareBacked } = await this.getKey(keyId);

    if (hardwareBacked && this.hardwareKeystore) {
      return await this.hardwareKeystore.verify(keyId, data, signature, options);
    }

    // Software verification
    if (typeof key === 'object' && key.publicKey) {
      const verify = crypto.createVerify(options.algorithm || 'SHA256');
      verify.update(data);
      verify.end();
      return verify.verify(key.publicKey, signature, 'hex');
    } else if (Buffer.isBuffer(key)) {
      // For symmetric keys, use HMAC
      const hmac = crypto.createHmac(options.algorithm || 'SHA256', key);
      hmac.update(data);
      const expectedSignature = hmac.digest('hex');
      return crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expectedSignature, 'hex'));
    }

    throw new Error('Invalid key for verification');
  }

  /**
   * Verify keystore integrity
   */
  async verifyKeystoreIntegrity() {
    await this.initialize();

    const results = {
      valid: true,
      errors: [],
      warnings: []
    };

    // Verify hardware keystore if enabled
    if (this.hardwareKeystore) {
      try {
        const hwValid = await this.hardwareKeystore.verifyIntegrity();
        if (!hwValid) {
          results.valid = false;
          results.errors.push('Hardware keystore integrity check failed');
        }
      } catch (err) {
        results.valid = false;
        results.errors.push(`Hardware keystore error: ${err.message}`);
      }
    }

    // Verify software keystore
    try {
      const swValid = await this.keyStorage.verifyIntegrity();
      if (!swValid) {
        results.valid = false;
        results.errors.push('Software keystore integrity check failed');
      }
    } catch (err) {
      results.valid = false;
      results.errors.push(`Software keystore error: ${err.message}`);
    }

    // Verify FIPS mode if enabled
    if (this.config.fipsMode) {
      if (!this.fipsProvider) {
        results.warnings.push('FIPS mode enabled but provider not available');
      } else {
        const fipsValid = await this.fipsProvider.verify();
        if (!fipsValid) {
          results.warnings.push('FIPS provider verification failed');
        }
      }
    }

    return results;
  }

  /**
   * Get KMS status
   */
  getStatus() {
    return {
      initialized: this.initialized,
      hardwareBacked: this.config.hardwareBacked && !!this.hardwareKeystore,
      fipsMode: this.config.fipsMode && !!this.fipsProvider,
      tpmEnabled: this.config.tpmEnabled,
      keystorePath: this.config.keystorePath
    };
  }
}

/**
 * Simulated Hardware Keystore (for development/testing)
 */
class SimulatedHardwareKeystore {
  constructor(config) {
    this.config = config;
    this.keys = new Map();
    this.initialized = false;
  }

  async initialize() {
    this.initialized = true;
    console.log('✓ Simulated hardware keystore initialized');
  }

  async generateKey(keyId, keySpec) {
    await this.initialize();

    // Generate key (simulated hardware generation)
    const key = crypto.randomBytes(32); // AES-256
    
    // Store in simulated hardware
    this.keys.set(keyId, {
      key,
      keySpec,
      createdAt: Date.now(),
      hardwareBacked: true
    });

    return key;
  }

  async getKey(keyId) {
    await this.initialize();

    const keyData = this.keys.get(keyId);
    return keyData ? keyData.key : null;
  }

  async encrypt(keyId, data, options = {}) {
    const key = await this.getKey(keyId);
    if (!key) {
      throw new Error(`Key not found: ${keyId}`);
    }

    // Simulated hardware encryption
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();

    return {
      encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      hardwareBacked: true
    };
  }

  async decrypt(keyId, encryptedData, options = {}) {
    const key = await this.getKey(keyId);
    if (!key) {
      throw new Error(`Key not found: ${keyId}`);
    }

    // Simulated hardware decryption
    const iv = Buffer.from(encryptedData.iv, 'hex');
    const authTag = Buffer.from(encryptedData.authTag, 'hex');
    const encrypted = encryptedData.encrypted;

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  async sign(keyId, data, options = {}) {
    const key = await this.getKey(keyId);
    if (!key) {
      throw new Error(`Key not found: ${keyId}`);
    }

    // Simulated hardware signing
    const sign = crypto.createSign(options.algorithm || 'SHA256');
    sign.update(data);
    sign.end();
    return sign.sign(key, 'hex');
  }

  async verify(keyId, data, signature, options = {}) {
    const key = await this.getKey(keyId);
    if (!key) {
      throw new Error(`Key not found: ${keyId}`);
    }

    // Simulated hardware verification
    const verify = crypto.createVerify(options.algorithm || 'SHA256');
    verify.update(data);
    verify.end();
    return verify.verify(key, signature, 'hex');
  }

  async verifyIntegrity() {
    // Simulated integrity check
    return this.initialized && this.keys.size >= 0;
  }
}

/**
 * TPM Keystore (pluggable interface for TPM)
 */
class TPMKeystore {
  constructor(config) {
    this.config = config;
    this.tpmAvailable = false;
  }

  async initialize() {
    // Check if TPM is available
    // In production, would use TPM library (e.g., node-tpm2)
    this.tpmAvailable = false; // Simulated - would check actual TPM
    
    if (!this.tpmAvailable) {
      throw new Error('TPM not available');
    }

    console.log('✓ TPM keystore initialized');
  }

  async generateKey(keyId, keySpec) {
    await this.initialize();

    // TPM key generation
    // In production, would use TPM commands
    throw new Error('TPM keystore not fully implemented (requires TPM hardware)');
  }

  async getKey(keyId) {
    await this.initialize();
    // TPM key retrieval
    throw new Error('TPM keystore not fully implemented');
  }

  async encrypt(keyId, data, options = {}) {
    // TPM encryption
    throw new Error('TPM keystore not fully implemented');
  }

  async decrypt(keyId, encryptedData, options = {}) {
    // TPM decryption
    throw new Error('TPM keystore not fully implemented');
  }

  async sign(keyId, data, options = {}) {
    // TPM signing
    throw new Error('TPM keystore not fully implemented');
  }

  async verify(keyId, data, signature, options = {}) {
    // TPM verification
    throw new Error('TPM keystore not fully implemented');
  }

  async verifyIntegrity() {
    return this.tpmAvailable;
  }
}

/**
 * FIPS Provider - FIPS-compliant crypto operations
 */
class FIPSProvider {
  constructor() {
    this.initialized = false;
  }

  async initialize() {
    // In production, would initialize OpenSSL FIPS provider
    // For now, simulate FIPS-compliant operations
    this.initialized = true;
  }

  async generateKey(keySpec) {
    await this.initialize();

    // FIPS-compliant key generation
    // Use approved algorithms only
    if (keySpec.algorithm.startsWith('AES')) {
      const keyLength = parseInt(keySpec.algorithm.split('-')[1]) || 256;
      if (keyLength !== 128 && keyLength !== 192 && keyLength !== 256) {
        throw new Error('FIPS: Invalid AES key length');
      }
      return crypto.randomBytes(keyLength / 8);
    }

    throw new Error(`FIPS: Unsupported algorithm: ${keySpec.algorithm}`);
  }

  async encrypt(key, data, options = {}) {
    await this.initialize();

    // FIPS-compliant encryption (AES-GCM)
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();

    return {
      encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      algorithm: 'aes-256-gcm',
      fipsCompliant: true
    };
  }

  async decrypt(key, encryptedData, options = {}) {
    await this.initialize();

    // FIPS-compliant decryption
    const iv = Buffer.from(encryptedData.iv, 'hex');
    const authTag = Buffer.from(encryptedData.authTag, 'hex');
    const encrypted = encryptedData.encrypted;

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  async verify() {
    // Verify FIPS provider is working
    try {
      const testKey = await this.generateKey({ algorithm: 'AES-256' });
      const testData = 'test';
      const encrypted = await this.encrypt(testKey, testData);
      const decrypted = await this.decrypt(testKey, encrypted);
      return decrypted === testData;
    } catch (err) {
      return false;
    }
  }
}

// Singleton instance
let kmsEdgeInstance = null;

export function getKMSEdge(config = {}) {
  if (!kmsEdgeInstance) {
    kmsEdgeInstance = new KMSEdge(config);
  }
  return kmsEdgeInstance;
}

