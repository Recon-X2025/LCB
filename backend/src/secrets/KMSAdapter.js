/**
 * KMS (Key Management Service) Adapter Interface
 * Supports keytar (OS keychain) and fallback encrypted keystore
 */

import { KeyStorage } from '../crypto/KeyStorage.js';
import { AESEncryption } from '../crypto/AESEncryption.js';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class KMSAdapter {
  constructor(options = {}) {
    this.useKeytar = options.useKeytar !== false; // Default: try keytar first
    this.keytar = null;
    this.keyStorage = null;
    this.storageManager = null;
    this.fallbackMode = false;
  }

  /**
   * Initialize KMS adapter
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Try to use keytar (OS keychain)
    if (this.useKeytar) {
      try {
        const keytar = await import('keytar');
        this.keytar = keytar.default || keytar;
        // Test keytar access
        await this.keytar.getPassword('lcb-test', 'test');
        console.log('✓ KMS: Using OS keychain (keytar)');
      } catch (err) {
        console.warn('Keytar not available, falling back to encrypted keystore:', err.message);
        this.fallbackMode = true;
      }
    } else {
      this.fallbackMode = true;
    }

    // Initialize fallback encrypted keystore
    if (this.fallbackMode) {
      const keystorePath = './data/keystore.json';
      this.keyStorage = new KeyStorage(keystorePath);
      await this.keyStorage.initialize();
      console.log('✓ KMS: Using encrypted keystore (fallback)');
    }
  }

  /**
   * Store a secret value
   */
  async storeSecret(service, account, secret) {
    if (this.keytar && !this.fallbackMode) {
      // Use OS keychain
      await this.keytar.setPassword(service, account, secret);
      return { method: 'keytar', service, account };
    } else {
      // Use encrypted keystore
      const key = `kms:${service}:${account}`;
      const encryptionKey = await this.keyStorage.getEncryptionKey('kms_secrets');
      const encryption = new AESEncryption(encryptionKey);
      const encrypted = encryption.encryptToString(secret);
      
      await this.storageManager.put(key, {
        encrypted,
        service,
        account,
        createdAt: new Date().toISOString()
      });
      
      return { method: 'keystore', key };
    }
  }

  /**
   * Retrieve a secret value
   */
  async getSecret(service, account) {
    if (this.keytar && !this.fallbackMode) {
      // Use OS keychain
      const secret = await this.keytar.getPassword(service, account);
      if (!secret) {
        throw new Error(`Secret not found: ${service}/${account}`);
      }
      return secret;
    } else {
      // Use encrypted keystore
      const key = `kms:${service}:${account}`;
      const stored = await this.storageManager.get(key);
      
      if (!stored) {
        throw new Error(`Secret not found: ${service}/${account}`);
      }

      const encryptionKey = await this.keyStorage.getEncryptionKey('kms_secrets');
      const encryption = new AESEncryption(encryptionKey);
      const decrypted = encryption.decrypt(stored.encrypted);
      
      return decrypted;
    }
  }

  /**
   * Delete a secret
   */
  async deleteSecret(service, account) {
    if (this.keytar && !this.fallbackMode) {
      // Use OS keychain
      const deleted = await this.keytar.deletePassword(service, account);
      return { success: deleted, method: 'keytar' };
    } else {
      // Use encrypted keystore
      const key = `kms:${service}:${account}`;
      const deleted = await this.storageManager.delete(key);
      return { success: deleted, method: 'keystore' };
    }
  }

  /**
   * List all secrets for a service
   */
  async listSecrets(service) {
    if (this.keytar && !this.fallbackMode) {
      // OS keychain doesn't support listing, return empty
      return [];
    } else {
      // List from encrypted keystore
      const prefix = `kms:${service}:`;
      const keys = await this.storageManager.list(prefix);
      return keys.map(key => {
        const parts = key.split(':');
        return parts[parts.length - 1]; // Return account name
      });
    }
  }

  /**
   * Get adapter status
   */
  getStatus() {
    return {
      method: this.fallbackMode ? 'keystore' : 'keytar',
      fallbackMode: this.fallbackMode,
      available: true
    };
  }
}

// Singleton instance
let kmsAdapterInstance = null;

/**
 * Get KMS adapter instance
 */
export function getKMSAdapter() {
  if (!kmsAdapterInstance) {
    kmsAdapterInstance = new KMSAdapter();
  }
  return kmsAdapterInstance;
}

