/**
 * Region Exporter - Exports tenant data for multi-region migration
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { getAuditLogger } from '../audit/AuditLogger.js';
import { AESEncryption } from '../crypto/AESEncryption.js';
import { KeyStorage } from '../crypto/KeyStorage.js';
import crypto from 'crypto';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

export class RegionExporter {
  constructor() {
    this.storageManager = null;
    this.secretsService = null;
    this.functionRuntime = null;
    this.triggerManager = null;
    this.pluginRegistry = null;
    this.identityStore = null;
    this.auditLogger = null;
  }

  /**
   * Set function runtime and trigger manager
   */
  setFunctionRuntime(functionRuntime) {
    this.functionRuntime = functionRuntime;
  }

  setTriggerManager(triggerManager) {
    this.triggerManager = triggerManager;
  }

  setPluginRegistry(pluginRegistry) {
    this.pluginRegistry = pluginRegistry;
  }

  setIdentityStore(identityStore) {
    this.identityStore = identityStore;
  }

  /**
   * Initialize exporter
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    try {
      const { getSecretsService } = await import('../secrets/SecretsService.js');
      this.secretsService = getSecretsService();
      if (this.secretsService && !this.secretsService.initialized) {
        await this.secretsService.initialize();
      }
    } catch (err) {
      console.warn('Secrets service not available:', err.message);
    }

    // FunctionRuntime and TriggerManager are passed as parameters or accessed via service registry
    // They will be set via setFunctionRuntime and setTriggerManager methods

    try {
      const { getPluginRegistry } = await import('../plugins/PluginRegistry.js');
      this.pluginRegistry = getPluginRegistry();
    } catch (err) {
      console.warn('Plugin registry not available:', err.message);
    }

    try {
      const { getIdentityStore } = await import('../auth/IdentityStore.js');
      this.identityStore = getIdentityStore();
    } catch (err) {
      console.warn('Identity store not available:', err.message);
    }

    this.auditLogger = getAuditLogger();
    await this.auditLogger.initialize();
  }

  /**
   * Export region data for a tenant
   */
  async exportRegion(tenant, options = {}) {
    await this.initialize();

    const {
      includeStorage = true,
      includeSecrets = true,
      includeFunctions = true,
      includeTriggers = true,
      includePlugins = true,
      includeRBAC = true,
      includeAuditLogs = true
    } = options;

    const exportData = {
      version: '1.0.0',
      tenant,
      exportedAt: new Date().toISOString(),
      exporterVersion: '1.0.0',
      data: {}
    };

    // 1. Export storage engine data
    if (includeStorage) {
      exportData.data.storage = await this.exportStorage(tenant);
    }

    // 2. Export secrets
    if (includeSecrets && this.secretsService) {
      exportData.data.secrets = await this.exportSecrets(tenant);
    }

    // 3. Export functions
    if (includeFunctions && this.functionRuntime) {
      exportData.data.functions = await this.exportFunctions(tenant);
    }

    // 4. Export triggers
    if (includeTriggers && this.triggerManager) {
      exportData.data.triggers = await this.exportTriggers(tenant);
    }

    // 5. Export plugins
    if (includePlugins && this.pluginRegistry) {
      exportData.data.plugins = await this.exportPlugins(tenant);
    }

    // 6. Export RBAC (users, roles, permissions)
    if (includeRBAC && this.identityStore) {
      exportData.data.rbac = await this.exportRBAC(tenant);
    }

    // 7. Export audit logs
    if (includeAuditLogs && this.auditLogger) {
      exportData.data.auditLogs = await this.exportAuditLogs(tenant);
    }

    // Calculate integrity hash
    const dataString = JSON.stringify(exportData.data);
    const integrityHash = crypto.createHash('sha256').update(dataString).digest('hex');
    exportData.integrityHash = integrityHash;

    // Generate signature
    const signature = await this.generateSignature(exportData);
    exportData.signature = signature;

    // Encrypt with AES-256-GCM
    const encryptedData = await this.encryptData(exportData);

    return {
      encryptedData,
      metadata: {
        tenant,
        exportedAt: exportData.exportedAt,
        size: JSON.stringify(encryptedData).length,
        integrityHash,
        signature
      }
    };
  }

  /**
   * Export storage engine data
   */
  async exportStorage(tenant) {
    const storageData = {};
    const keys = await this.storageManager.list(`tenant:${tenant}:`);
    
    for (const key of keys) {
      const value = await this.storageManager.get(key);
      if (value !== null) {
        storageData[key] = value;
      }
    }

    // Also export KV store data if available
    try {
      const kvKeys = await this.storageManager.list(`kv:${tenant}:`);
      for (const key of kvKeys) {
        const value = await this.storageManager.get(key);
        if (value !== null) {
          storageData[key] = value;
        }
      }
    } catch (err) {
      console.warn('KV store export failed:', err.message);
    }

    return storageData;
  }

  /**
   * Export secrets
   */
  async exportSecrets(tenant) {
    if (!this.secretsService) {
      return {};
    }

    const secrets = {};
    const secretKeys = await this.storageManager.list(`secrets:${tenant}:`);

    for (const key of secretKeys) {
      const metadata = await this.storageManager.get(key);
      if (metadata) {
        // Get the actual secret value from KMS
        try {
          const secretValue = await this.secretsService.getSecret(metadata.key, { tenant });
          secrets[metadata.key] = {
            metadata,
            value: secretValue.value // This is already decrypted by getSecret
          };
        } catch (err) {
          console.warn(`Failed to export secret ${metadata.key}:`, err.message);
          // Export metadata only
          secrets[metadata.key] = { metadata };
        }
      }
    }

    return secrets;
  }

  /**
   * Export functions
   */
  async exportFunctions(tenant) {
    if (!this.functionRuntime) {
      return {};
    }

    const functions = {};
    const functionsPath = this.functionRuntime.functionsPath || './functions';
    const { readdir, readFile, stat } = await import('fs/promises');
    const { join } = await import('path');

    try {
      const entries = await readdir(functionsPath, { withFileTypes: true });
      
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const functionId = entry.name;
          const configPath = join(functionsPath, functionId, 'config.json');
          
          if (existsSync(configPath)) {
            const config = JSON.parse(await readFile(configPath, 'utf-8'));
            
            // Read function code
            const ext = config.language === 'python' ? '.py' : '.js';
            const codePath = join(functionsPath, functionId, `function${ext}`);
            
            if (existsSync(codePath)) {
              const code = await readFile(codePath, 'utf-8');
              functions[functionId] = {
                config,
                code
              };
            }
          }
        }
      }
    } catch (err) {
      console.warn('Function export failed:', err.message);
    }

    return functions;
  }

  /**
   * Export triggers
   */
  async exportTriggers(tenant) {
    if (!this.triggerManager) {
      return {};
    }

    const allTriggers = this.triggerManager.getAllTriggers();
    return allTriggers;
  }

  /**
   * Export plugins
   */
  async exportPlugins(tenant) {
    if (!this.pluginRegistry) {
      return {};
    }

    const plugins = {};
    const pluginList = Array.from(this.pluginRegistry.plugins.values());

    for (const plugin of pluginList) {
      // Export plugin configuration
      const pluginConfig = await this.storageManager.get(`plugin:${plugin.id}:config`) || {};
      plugins[plugin.id] = {
        id: plugin.id,
        name: plugin.name,
        version: plugin.version,
        enabled: plugin.enabled,
        config: pluginConfig,
        manifest: plugin.manifest
      };
    }

    return plugins;
  }

  /**
   * Export RBAC data
   */
  async exportRBAC(tenant) {
    if (!this.identityStore) {
      return {};
    }

    const rbacData = {
      users: {},
      roles: {}
    };

    // Export users for this tenant
    const usersData = await this.storageManager.get('auth:users') || {};
    for (const [userId, userData] of Object.entries(usersData)) {
      if (userData.tenant === tenant) {
        // Don't export password hash for security
        rbacData.users[userId] = {
          id: userData.id,
          username: userData.username,
          role: userData.role,
          tenant: userData.tenant,
          createdAt: userData.createdAt,
          external_id: userData.external_id,
          provider: userData.provider,
          last_login: userData.last_login,
          totpEnabled: userData.totpEnabled
        };
      }
    }

    // Export role configurations if any
    const rolesConfig = await this.storageManager.get(`rbac:${tenant}:roles`) || {};
    rbacData.roles = rolesConfig;

    return rbacData;
  }

  /**
   * Export audit logs
   */
  async exportAuditLogs(tenant) {
    if (!this.auditLogger) {
      return [];
    }

    const auditLogs = await this.auditLogger.query({
      limit: 10000 // Export up to 10k audit logs
    });

    // Filter by tenant if available
    const tenantLogs = auditLogs.filter(log => {
      return log.metadata?.tenant === tenant || !log.metadata?.tenant;
    });

    return tenantLogs;
  }

  /**
   * Generate signature for export data
   */
  async generateSignature(data) {
    const keyStorage = new KeyStorage();
    await keyStorage.initialize();
    const signingKey = await keyStorage.getEncryptionKey('region-signing');

    const dataString = JSON.stringify(data);
    const signature = crypto.createHmac('sha256', signingKey).update(dataString).digest('hex');

    return signature;
  }

  /**
   * Encrypt export data with AES-256-GCM
   */
  async encryptData(data) {
    const keyStorage = new KeyStorage();
    await keyStorage.initialize();
    const encryptionKey = await keyStorage.getEncryptionKey('region-export');

    const encryption = new AESEncryption(encryptionKey);
    const encrypted = encryption.encryptToString(JSON.stringify(data));

    return encrypted;
  }

  /**
   * Decrypt data (for testing purposes)
   */
  async decryptData(encryptedData) {
    const keyStorage = new KeyStorage();
    await keyStorage.initialize();
    const encryptionKey = await keyStorage.getEncryptionKey('region-export');

    const encryption = new AESEncryption(encryptionKey);
    const decrypted = encryption.decrypt(encryptedData);

    return JSON.parse(decrypted);
  }

  /**
   * Save export to file
   */
  async saveToFile(exportResult, filePath) {
    const exportFile = {
      format: 'lcregion',
      version: '1.0.0',
      metadata: exportResult.metadata,
      data: exportResult.encryptedData
    };

    const { dirname } = await import('path');
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(exportFile, null, 2), 'utf-8');

    return filePath;
  }
}

// Singleton instance
let regionExporterInstance = null;

export function getRegionExporter() {
  if (!regionExporterInstance) {
    regionExporterInstance = new RegionExporter();
  }
  return regionExporterInstance;
}

