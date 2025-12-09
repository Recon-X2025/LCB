/**
 * Secrets Controller - Business logic for secrets management
 */

import { getSecretsStore } from './secretsStore.js';

export class SecretsController {
  constructor() {
    this.secretsStore = getSecretsStore();
  }

  /**
   * Initialize controller
   */
  async initialize() {
    await this.secretsStore.initialize();
  }

  /**
   * Create a secret
   * @param {string} key - Secret key
   * @param {string} value - Secret value
   * @param {string} tenant - Tenant identifier
   * @param {object} metadata - Optional metadata
   * @returns {Promise<object>}
   */
  async createSecret(key, value, tenant, metadata = {}) {
    // Validate key
    if (!key || typeof key !== 'string' || key.trim().length === 0) {
      throw new Error('Secret key is required and must be a non-empty string');
    }

    // Validate value
    if (value === undefined || value === null) {
      throw new Error('Secret value is required');
    }

    // Check if secret already exists
    const exists = await this.secretsStore.hasSecret(key, tenant);
    if (exists) {
      throw new Error(`Secret ${key} already exists`);
    }

    // Create secret
    return await this.secretsStore.createSecret(key, String(value), tenant, metadata);
  }

  /**
   * Get a secret value
   * @param {string} key - Secret key
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<string|null>}
   */
  async getSecret(key, tenant) {
    if (!key || typeof key !== 'string') {
      throw new Error('Secret key is required');
    }

    return await this.secretsStore.getSecret(key, tenant);
  }

  /**
   * Get secret metadata (without value)
   * @param {string} key - Secret key
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object|null>}
   */
  async getSecretMetadata(key, tenant) {
    if (!key || typeof key !== 'string') {
      throw new Error('Secret key is required');
    }

    return await this.secretsStore.getSecretMetadata(key, tenant);
  }

  /**
   * List all secrets for a tenant
   * @param {string} tenant - Tenant identifier
   * @param {string} prefix - Optional key prefix filter
   * @returns {Promise<Array>}
   */
  async listSecrets(tenant, prefix = '') {
    return await this.secretsStore.listSecrets(tenant, prefix);
  }

  /**
   * Delete a secret
   * @param {string} key - Secret key
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<boolean>}
   */
  async deleteSecret(key, tenant) {
    if (!key || typeof key !== 'string') {
      throw new Error('Secret key is required');
    }

    const deleted = await this.secretsStore.deleteSecret(key, tenant);
    if (!deleted) {
      throw new Error(`Secret ${key} not found`);
    }

    return true;
  }

  /**
   * Rotate a secret
   * @param {string} key - Secret key
   * @param {string} newValue - New secret value
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>}
   */
  async rotateSecret(key, newValue, tenant) {
    if (!key || typeof key !== 'string') {
      throw new Error('Secret key is required');
    }

    if (newValue === undefined || newValue === null) {
      throw new Error('New secret value is required');
    }

    return await this.secretsStore.rotateSecret(key, String(newValue), tenant);
  }

  /**
   * Update secret metadata
   * @param {string} key - Secret key
   * @param {string} tenant - Tenant identifier
   * @param {object} updates - Metadata updates
   * @returns {Promise<object>}
   */
  async updateSecretMetadata(key, tenant, updates) {
    if (!key || typeof key !== 'string') {
      throw new Error('Secret key is required');
    }

    // Validate updates
    const allowedFields = ['description', 'tags', 'rotationPolicy'];
    const filteredUpdates = {};
    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        filteredUpdates[field] = updates[field];
      }
    }

    return await this.secretsStore.updateSecretMetadata(key, tenant, filteredUpdates);
  }

  /**
   * Get all secrets for function execution context (read-only)
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Object with secret keys and values
   */
  async getSecretsForContext(tenant) {
    const secrets = await this.listSecrets(tenant);
    const context = {};

    for (const secret of secrets) {
      const value = await this.getSecret(secret.key, tenant);
      if (value !== null) {
        context[secret.key] = value;
      }
    }

    return context;
  }
}

// Singleton instance
let controllerInstance = null;

/**
 * Get the global secrets controller instance
 * @returns {SecretsController}
 */
export function getSecretsController() {
  if (!controllerInstance) {
    controllerInstance = new SecretsController();
  }
  return controllerInstance;
}

