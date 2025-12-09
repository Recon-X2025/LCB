/**
 * Secrets Store - AES-256 Encrypted Vault
 * Stores secrets encrypted at rest with per-tenant isolation
 */

import { AESEncryption } from '../crypto/AESEncryption.js';
import { KeyStorage } from '../crypto/KeyStorage.js';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { addTenantPrefix, removeTenantPrefix, filterKeysByTenant } from '../auth/TenantIsolation.js';

export class SecretsStore {
  constructor() {
    this.keyStorage = null;
    this.encryption = null;
    this.storageManager = null;
    this.initialized = false;
  }

  /**
   * Initialize secrets store
   */
  async initialize() {
    if (this.initialized) {
      return;
    }

    // Initialize key storage
    const keystorePath = './data/keystore.json';
    this.keyStorage = new KeyStorage(keystorePath);
    await this.keyStorage.initialize();

    // Get encryption key for secrets
    const encryptionKey = await this.keyStorage.getEncryptionKey('secrets');
    this.encryption = new AESEncryption(encryptionKey);

    // Get storage manager
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    this.initialized = true;
    console.log('✓ Secrets store initialized');
  }

  /**
   * Ensure store is initialized
   */
  async ensureInitialized() {
    if (!this.initialized) {
      await this.initialize();
    }
  }

  /**
   * Create a secret
   * @param {string} key - Secret key
   * @param {string} value - Secret value
   * @param {string} tenant - Tenant identifier
   * @param {object} metadata - Optional metadata (description, tags, etc.)
   * @returns {Promise<object>} - Created secret metadata
   */
  async createSecret(key, value, tenant, metadata = {}) {
    await this.ensureInitialized();

    // Encrypt the secret value
    const encrypted = this.encryption.encryptToString(value);

    // Create secret metadata
    const secretMetadata = {
      key,
      tenant,
      encrypted,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
      description: metadata.description || '',
      tags: metadata.tags || [],
      rotationPolicy: metadata.rotationPolicy || null
    };

    // Store with tenant prefix
    const storageKey = addTenantPrefix(key, tenant, 'secrets');
    await this.storageManager.put(storageKey, secretMetadata);

    return {
      key,
      tenant,
      createdAt: secretMetadata.createdAt,
      version: secretMetadata.version,
      description: secretMetadata.description,
      tags: secretMetadata.tags
    };
  }

  /**
   * Get a secret value (decrypted)
   * @param {string} key - Secret key
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<string|null>} - Decrypted secret value or null
   */
  async getSecret(key, tenant) {
    await this.ensureInitialized();

    const storageKey = addTenantPrefix(key, tenant, 'secrets');
    const secretMetadata = await this.storageManager.get(storageKey);

    if (!secretMetadata) {
      return null;
    }

    // Decrypt the secret
    try {
      const decrypted = this.encryption.decrypt(secretMetadata.encrypted);
      return decrypted;
    } catch (err) {
      console.error(`Failed to decrypt secret ${key}:`, err.message);
      return null;
    }
  }

  /**
   * Get secret metadata (without value)
   * @param {string} key - Secret key
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object|null>} - Secret metadata or null
   */
  async getSecretMetadata(key, tenant) {
    await this.ensureInitialized();

    const storageKey = addTenantPrefix(key, tenant, 'secrets');
    const secretMetadata = await this.storageManager.get(storageKey);

    if (!secretMetadata) {
      return null;
    }

    // Return metadata without encrypted value
    return {
      key: secretMetadata.key,
      tenant: secretMetadata.tenant,
      createdAt: secretMetadata.createdAt,
      updatedAt: secretMetadata.updatedAt,
      version: secretMetadata.version,
      description: secretMetadata.description,
      tags: secretMetadata.tags,
      rotationPolicy: secretMetadata.rotationPolicy
    };
  }

  /**
   * List all secrets for a tenant
   * @param {string} tenant - Tenant identifier
   * @param {string} prefix - Optional key prefix filter
   * @returns {Promise<Array>} - Array of secret metadata (without values)
   */
  async listSecrets(tenant, prefix = '') {
    await this.ensureInitialized();

    // Get all keys with tenant prefix
    const allKeys = await this.storageManager.list('secrets');
    const tenantKeys = filterKeysByTenant(allKeys, tenant, 'secrets');

    // Filter by prefix if provided
    const filteredKeys = prefix
      ? tenantKeys.filter(key => key.startsWith(prefix))
      : tenantKeys;

    // Fetch metadata for each secret
    const secrets = [];
    for (const key of filteredKeys) {
      const metadata = await this.getSecretMetadata(key, tenant);
      if (metadata) {
        secrets.push(metadata);
      }
    }

    return secrets;
  }

  /**
   * Delete a secret
   * @param {string} key - Secret key
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<boolean>} - True if deleted, false if not found
   */
  async deleteSecret(key, tenant) {
    await this.ensureInitialized();

    const storageKey = addTenantPrefix(key, tenant, 'secrets');
    return await this.storageManager.delete(storageKey);
  }

  /**
   * Rotate a secret (create new version)
   * @param {string} key - Secret key
   * @param {string} newValue - New secret value
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Updated secret metadata
   */
  async rotateSecret(key, newValue, tenant) {
    await this.ensureInitialized();

    const storageKey = addTenantPrefix(key, tenant, 'secrets');
    const existing = await this.storageManager.get(storageKey);

    if (!existing) {
      throw new Error(`Secret ${key} not found`);
    }

    // Encrypt new value
    const encrypted = this.encryption.encryptToString(newValue);

    // Update metadata
    const updated = {
      ...existing,
      encrypted,
      updatedAt: new Date().toISOString(),
      version: (existing.version || 1) + 1,
      lastRotatedAt: new Date().toISOString()
    };

    await this.storageManager.put(storageKey, updated);

    return {
      key: updated.key,
      tenant: updated.tenant,
      version: updated.version,
      updatedAt: updated.updatedAt,
      lastRotatedAt: updated.lastRotatedAt
    };
  }

  /**
   * Update secret metadata
   * @param {string} key - Secret key
   * @param {string} tenant - Tenant identifier
   * @param {object} updates - Metadata updates
   * @returns {Promise<object>} - Updated secret metadata
   */
  async updateSecretMetadata(key, tenant, updates) {
    await this.ensureInitialized();

    const storageKey = addTenantPrefix(key, tenant, 'secrets');
    const existing = await this.storageManager.get(storageKey);

    if (!existing) {
      throw new Error(`Secret ${key} not found`);
    }

    const updated = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    await this.storageManager.put(storageKey, updated);

    return {
      key: updated.key,
      tenant: updated.tenant,
      description: updated.description,
      tags: updated.tags,
      updatedAt: updated.updatedAt
    };
  }

  /**
   * Check if secret exists
   * @param {string} key - Secret key
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<boolean>}
   */
  async hasSecret(key, tenant) {
    await this.ensureInitialized();

    const storageKey = addTenantPrefix(key, tenant, 'secrets');
    return await this.storageManager.has(storageKey);
  }
}

// Singleton instance
let secretsStoreInstance = null;

/**
 * Get the global secrets store instance
 * @returns {SecretsStore}
 */
export function getSecretsStore() {
  if (!secretsStoreInstance) {
    secretsStoreInstance = new SecretsStore();
  }
  return secretsStoreInstance;
}

