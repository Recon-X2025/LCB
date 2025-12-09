/**
 * Secrets Service - CRUD, versioning, and RBAC enforcement
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { getKMSAdapter } from './KMSAdapter.js';
import { getAuditLogger } from '../audit/AuditLogger.js';
import crypto from 'crypto';

export class SecretsService {
  constructor() {
    this.storageManager = null;
    this.kmsAdapter = null;
    this.auditLogger = null;
  }

  /**
   * Initialize secrets service
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    this.kmsAdapter = getKMSAdapter();
    await this.kmsAdapter.initialize();

    this.auditLogger = getAuditLogger();
    await this.auditLogger.initialize();

    console.log('✓ Secrets service initialized');
  }

  /**
   * Create a secret
   */
  async createSecret(key, value, options = {}) {
    const {
      tenant = 'default',
      description = '',
      rotationPolicy = null,
      tags = {},
      userId = null
    } = options;

    // Check RBAC - user must have secrets:create permission for tenant
    // This will be enforced at the API level

    // Generate secret ID
    const secretId = `secret-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const version = 1;

    // Store encrypted value in KMS
    const kmsResult = await this.kmsAdapter.storeSecret('lcb-secrets', secretId, value);

    // Store metadata
    const metadata = {
      id: secretId,
      key,
      version,
      tenant,
      description,
      rotationPolicy,
      tags,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: userId,
      kmsMethod: kmsResult.method,
      versions: [{
        version: 1,
        createdAt: new Date().toISOString(),
        createdBy: userId
      }]
    };

    await this.storageManager.put(`secrets:${tenant}:${key}`, metadata);

    // Audit log
    await this.auditLogger.log({
      event: 'secret-created',
      userId,
      metadata: {
        secretId,
        key,
        tenant,
        hasValue: true
      },
      success: true
    });

    return {
      id: secretId,
      key,
      version,
      tenant,
      description,
      rotationPolicy,
      tags,
      createdAt: metadata.createdAt,
      kmsMethod: kmsResult.method
    };
  }

  /**
   * Get a secret value
   */
  async getSecret(key, tenant = 'default', userId = null) {
    // Check RBAC - enforced at API level

    const metadata = await this.storageManager.get(`secrets:${tenant}:${key}`);
    if (!metadata) {
      throw new Error(`Secret not found: ${key} for tenant ${tenant}`);
    }

    // Retrieve from KMS
    const value = await this.kmsAdapter.getSecret('lcb-secrets', metadata.id);

    // Audit log
    await this.auditLogger.log({
      event: 'secret-accessed',
      userId,
      metadata: {
        secretId: metadata.id,
        key,
        tenant
      },
      success: true
    });

    return {
      key,
      value,
      version: metadata.version,
      tenant,
      description: metadata.description,
      tags: metadata.tags,
      createdAt: metadata.createdAt,
      updatedAt: metadata.updatedAt
    };
  }

  /**
   * Update a secret (creates new version)
   */
  async updateSecret(key, value, options = {}) {
    const {
      tenant = 'default',
      userId = null
    } = options;

    const metadata = await this.storageManager.get(`secrets:${tenant}:${key}`);
    if (!metadata) {
      throw new Error(`Secret not found: ${key} for tenant ${tenant}`);
    }

    // Create new version
    const newVersion = metadata.version + 1;

    // Store new value in KMS
    await this.kmsAdapter.storeSecret('lcb-secrets', metadata.id, value);

    // Update metadata
    metadata.version = newVersion;
    metadata.updatedAt = new Date().toISOString();
    metadata.versions.push({
      version: newVersion,
      createdAt: new Date().toISOString(),
      createdBy: userId
    });

    await this.storageManager.put(`secrets:${tenant}:${key}`, metadata);

    // Audit log
    await this.auditLogger.log({
      event: 'secret-updated',
      userId,
      metadata: {
        secretId: metadata.id,
        key,
        tenant,
        version: newVersion
      },
      success: true
    });

    return {
      id: metadata.id,
      key,
      version: newVersion,
      tenant,
      updatedAt: metadata.updatedAt
    };
  }

  /**
   * Delete a secret
   */
  async deleteSecret(key, tenant = 'default', userId = null) {
    const metadata = await this.storageManager.get(`secrets:${tenant}:${key}`);
    if (!metadata) {
      throw new Error(`Secret not found: ${key} for tenant ${tenant}`);
    }

    // Delete from KMS
    await this.kmsAdapter.deleteSecret('lcb-secrets', metadata.id);

    // Delete metadata
    await this.storageManager.delete(`secrets:${tenant}:${key}`);

    // Audit log
    await this.auditLogger.log({
      event: 'secret-deleted',
      userId,
      metadata: {
        secretId: metadata.id,
        key,
        tenant
      },
      success: true
    });

    return { success: true, key, tenant };
  }

  /**
   * List secrets for a tenant
   */
  async listSecrets(tenant = 'default', userId = null) {
    const prefix = `secrets:${tenant}:`;
    const keys = await this.storageManager.list(prefix);
    
    const secrets = [];
    for (const key of keys) {
      try {
        const metadata = await this.storageManager.get(key);
        if (metadata) {
          secrets.push({
            id: metadata.id,
            key: metadata.key,
            version: metadata.version,
            tenant: metadata.tenant,
            description: metadata.description,
            tags: metadata.tags,
            createdAt: metadata.createdAt,
            updatedAt: metadata.updatedAt,
            rotationPolicy: metadata.rotationPolicy
          });
        }
      } catch (err) {
        console.warn(`Failed to load secret metadata for ${key}:`, err);
      }
    }

    // Audit log
    await this.auditLogger.log({
      event: 'secrets-listed',
      userId,
      metadata: {
        tenant,
        count: secrets.length
      },
      success: true
    });

    return secrets;
  }

  /**
   * Get secret versions
   */
  async getSecretVersions(key, tenant = 'default') {
    const metadata = await this.storageManager.get(`secrets:${tenant}:${key}`);
    if (!metadata) {
      throw new Error(`Secret not found: ${key} for tenant ${tenant}`);
    }

    return {
      key,
      tenant,
      currentVersion: metadata.version,
      versions: metadata.versions || []
    };
  }

  /**
   * Set rotation policy
   */
  async setRotationPolicy(key, policy, tenant = 'default', userId = null) {
    const metadata = await this.storageManager.get(`secrets:${tenant}:${key}`);
    if (!metadata) {
      throw new Error(`Secret not found: ${key} for tenant ${tenant}`);
    }

    metadata.rotationPolicy = policy;
    metadata.updatedAt = new Date().toISOString();
    await this.storageManager.put(`secrets:${tenant}:${key}`, metadata);

    // Audit log
    await this.auditLogger.log({
      event: 'secret-rotation-policy-set',
      userId,
      metadata: {
        secretId: metadata.id,
        key,
        tenant,
        policy
      },
      success: true
    });

    return { success: true, key, tenant, policy };
  }

  /**
   * Get rotation policy
   */
  async getRotationPolicy(key, tenant = 'default') {
    const metadata = await this.storageManager.get(`secrets:${tenant}:${key}`);
    if (!metadata) {
      throw new Error(`Secret not found: ${key} for tenant ${tenant}`);
    }

    return metadata.rotationPolicy || null;
  }

  /**
   * Get storage manager (for external access)
   */
  getStorageManager() {
    return this.storageManager;
  }
}

// Singleton instance
let secretsServiceInstance = null;

/**
 * Get secrets service instance
 */
export function getSecretsService() {
  if (!secretsServiceInstance) {
    secretsServiceInstance = new SecretsService();
  }
  return secretsServiceInstance;
}

