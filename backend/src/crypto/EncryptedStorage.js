import { AESEncryption } from './AESEncryption.js';
import { KeyStorage } from './KeyStorage.js';

/**
 * Encrypted Storage Wrapper - Adds encryption at rest to storage engines
 */
export class EncryptedStorage {
  constructor(baseStorage, keyStorage) {
    this.baseStorage = baseStorage;
    this.keyStorage = keyStorage;
    this.encryption = null;
    this.initialized = false;
  }

  /**
   * Initialize encryption
   */
  async initialize() {
    if (this.initialized) {
      return;
    }

    await this.keyStorage.initialize();
    const encryptionKey = await this.keyStorage.getEncryptionKey('storage');
    this.encryption = new AESEncryption(encryptionKey);
    this.initialized = true;
  }

  /**
   * Encrypt and store
   */
  async put(key, value) {
    await this.initialize();
    
    const encrypted = this.encryption.encryptToString(value);
    return this.baseStorage.put(key, encrypted);
  }

  async batchPut(items) {
    await this.initialize();
    const encryptedItems = items.map(({ key, value }) => ({
      key,
      value: this.encryption.encryptToString(value)
    }));
    if (typeof this.baseStorage.batchPut === 'function') {
      return this.baseStorage.batchPut(encryptedItems);
    }
    await Promise.all(encryptedItems.map(({ key, value }) => this.baseStorage.put(key, value)));
    return true;
  }

  async batchDelete(keys) {
    if (typeof this.baseStorage.batchDelete === 'function') {
      return this.baseStorage.batchDelete(keys);
    }
    const results = await Promise.all(keys.map((key) => this.baseStorage.delete(key)));
    return results.every(Boolean);
  }

  /**
   * Retrieve and decrypt
   */
  async get(key) {
    await this.initialize();
    
    const encrypted = await this.baseStorage.get(key);
    if (encrypted === null) {
      return null;
    }

    try {
      return this.encryption.decrypt(encrypted);
    } catch (err) {
      console.error(`Failed to decrypt key ${key}:`, err);
      return null;
    }
  }

  /**
   * Delete
   */
  async delete(key) {
    return this.baseStorage.delete(key);
  }

  /**
   * List keys (no decryption needed)
   */
  async list(prefix = '') {
    return this.baseStorage.list(prefix);
  }

  /**
   * Check if key exists
   */
  async has(key) {
    return this.baseStorage.has(key);
  }

  /**
   * Get stats
   */
  async getStats() {
    return this.baseStorage.getStats();
  }

  /**
   * Close
   */
  async close() {
    return this.baseStorage.close();
  }
}

