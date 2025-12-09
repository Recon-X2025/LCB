/**
 * Region Importer - Imports tenant data from exported region files
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { getAuditLogger } from '../audit/AuditLogger.js';
import { AESEncryption } from '../crypto/AESEncryption.js';
import { KeyStorage } from '../crypto/KeyStorage.js';
import crypto from 'crypto';
import { readFile } from 'fs/promises';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

export class RegionImporter {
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
   * Initialize importer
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
   * Validate and verify import file
   */
  async validateImportFile(filePath) {
    const fileContent = await readFile(filePath, 'utf-8');
    const importFile = JSON.parse(fileContent);

    // Check format
    if (importFile.format !== 'lcregion') {
      throw new Error('Invalid file format. Expected .lcregion format.');
    }

    // Decrypt data
    const decryptedData = await this.decryptData(importFile.data);

    // Verify integrity hash
    const dataString = JSON.stringify(decryptedData.data);
    const calculatedHash = crypto.createHash('sha256').update(dataString).digest('hex');
    
    if (calculatedHash !== decryptedData.integrityHash) {
      throw new Error('Integrity check failed. File may be corrupted.');
    }

    // Verify signature
    const isValid = await this.verifySignature(decryptedData, decryptedData.signature);
    if (!isValid) {
      throw new Error('Signature verification failed. File may be tampered with.');
    }

    return {
      valid: true,
      tenant: decryptedData.tenant,
      exportedAt: decryptedData.exportedAt,
      itemsCount: this.countItems(decryptedData.data),
      size: fileContent.length
    };
  }

  /**
   * Import region data from file
   */
  async importRegion(filePath, options = {}) {
    await this.initialize();

    const {
      overwrite = false,
      dryRun = false
    } = options;

    // Validate file first
    const validation = await this.validateImportFile(filePath);
    
    if (dryRun) {
      return {
        success: true,
        dryRun: true,
        tenant: validation.tenant,
        itemsCount: validation.itemsCount,
        size: validation.size
      };
    }

    // Read and decrypt file
    const fileContent = await readFile(filePath, 'utf-8');
    const importFile = JSON.parse(fileContent);
    const decryptedData = await this.decryptData(importFile.data);

    const tenant = decryptedData.tenant;
    const data = decryptedData.data;
    let itemsImported = 0;

    // 1. Import storage engine data
    if (data.storage) {
      itemsImported += await this.importStorage(tenant, data.storage, overwrite);
    }

    // 2. Import secrets
    if (data.secrets && this.secretsService) {
      itemsImported += await this.importSecrets(tenant, data.secrets, overwrite);
    }

    // 3. Import functions
    if (data.functions && this.functionRuntime) {
      itemsImported += await this.importFunctions(tenant, data.functions, overwrite);
    }

    // 4. Import triggers
    if (data.triggers && this.triggerManager) {
      itemsImported += await this.importTriggers(tenant, data.triggers, overwrite);
    }

    // 5. Import plugins
    if (data.plugins && this.pluginRegistry) {
      itemsImported += await this.importPlugins(tenant, data.plugins, overwrite);
    }

    // 6. Import RBAC
    if (data.rbac && this.identityStore) {
      itemsImported += await this.importRBAC(tenant, data.rbac, overwrite);
    }

    // 7. Import audit logs
    if (data.auditLogs && this.auditLogger) {
      itemsImported += await this.importAuditLogs(tenant, data.auditLogs, overwrite);
    }

    // Log import event
    await this.auditLogger.log({
      event: 'region-imported',
      metadata: {
        tenant,
        itemsImported,
        exportedAt: decryptedData.exportedAt,
        importedAt: new Date().toISOString()
      },
      success: true
    });

    return {
      success: true,
      tenant,
      itemsImported,
      importedAt: new Date().toISOString()
    };
  }

  /**
   * Import storage engine data
   */
  async importStorage(tenant, storageData, overwrite) {
    let count = 0;
    for (const [key, value] of Object.entries(storageData)) {
      if (!overwrite) {
        const existing = await this.storageManager.get(key);
        if (existing !== null) {
          continue; // Skip existing keys
        }
      }
      await this.storageManager.put(key, value);
      count++;
    }
    return count;
  }

  /**
   * Import secrets
   */
  async importSecrets(tenant, secretsData, overwrite) {
    if (!this.secretsService) {
      return 0;
    }

    let count = 0;
    for (const [key, secretData] of Object.entries(secretsData)) {
      if (!overwrite) {
        try {
          await this.secretsService.getSecret(key, { tenant });
          continue; // Skip existing secrets
        } catch (err) {
          // Secret doesn't exist, proceed with import
        }
      }

      if (secretData.value) {
        await this.secretsService.createSecret(key, secretData.value, {
          tenant,
          description: secretData.metadata?.description || '',
          rotationPolicy: secretData.metadata?.rotationPolicy || null,
          tags: secretData.metadata?.tags || {}
        });
        count++;
      }
    }
    return count;
  }

  /**
   * Import functions
   */
  async importFunctions(tenant, functionsData, overwrite) {
    if (!this.functionRuntime) {
      return 0;
    }

    let count = 0;
    for (const [functionId, functionData] of Object.entries(functionsData)) {
      if (!overwrite) {
        const functionPath = join(this.functionRuntime.functionsPath, functionId);
        if (existsSync(join(functionPath, 'config.json'))) {
          continue; // Skip existing functions
        }
      }

      await this.functionRuntime.createFunction(functionId, {
        language: functionData.config.language || 'javascript',
        code: functionData.code,
        triggers: functionData.config.triggers || [],
        resourceLimits: functionData.config.resourceLimits || {},
        filesystemRestrictions: functionData.config.filesystemRestrictions || []
      });
      count++;
    }
    return count;
  }

  /**
   * Import triggers
   */
  async importTriggers(tenant, triggersData, overwrite) {
    if (!this.triggerManager) {
      return 0;
    }

    let count = 0;

    // Import HTTP triggers
    if (triggersData.http) {
      for (const trigger of triggersData.http) {
        this.triggerManager.registerHTTPTrigger(
          trigger.functionId,
          trigger.path,
          trigger.method
        );
        count++;
      }
    }

    // Import queue triggers
    if (triggersData.queue) {
      for (const trigger of triggersData.queue) {
        this.triggerManager.registerQueueTrigger(
          trigger.queueName,
          trigger.functionId
        );
        count++;
      }
    }

    // Import cron triggers
    if (triggersData.cron) {
      for (const trigger of triggersData.cron) {
        this.triggerManager.registerCronTrigger(
          trigger.functionId,
          trigger.schedule
        );
        count++;
      }
    }

    // Import KV watch triggers
    if (triggersData.kvWatch) {
      for (const trigger of triggersData.kvWatch) {
        this.triggerManager.registerKVWatchTrigger(
          trigger.keyPattern,
          trigger.functionId
        );
        count++;
      }
    }

    return count;
  }

  /**
   * Import plugins
   */
  async importPlugins(tenant, pluginsData, overwrite) {
    if (!this.pluginRegistry) {
      return 0;
    }

    let count = 0;
    for (const [pluginId, pluginData] of Object.entries(pluginsData)) {
      // Store plugin configuration
      await this.storageManager.put(`plugin:${pluginId}:config`, {
        enabled: pluginData.enabled,
        config: pluginData.config
      });
      count++;
    }
    return count;
  }

  /**
   * Import RBAC data
   */
  async importRBAC(tenant, rbacData, overwrite) {
    if (!this.identityStore) {
      return 0;
    }

    let count = 0;

    // Import users (note: passwords won't be imported for security)
    if (rbacData.users) {
      for (const [userId, userData] of Object.entries(rbacData.users)) {
        // Users will need to reset passwords after import
        // We only import metadata
        const existingUsers = await this.storageManager.get('auth:users') || {};
        if (!overwrite && existingUsers[userId]) {
          continue;
        }
        // Note: User creation requires password, so we'll skip user import
        // and only import role configurations
      }
    }

    // Import role configurations
    if (rbacData.roles) {
      await this.storageManager.put(`rbac:${tenant}:roles`, rbacData.roles);
      count++;
    }

    return count;
  }

  /**
   * Import audit logs
   */
  async importAuditLogs(tenant, auditLogs, overwrite) {
    if (!this.auditLogger) {
      return 0;
    }

    let count = 0;
    for (const logEntry of auditLogs) {
      // Re-import audit logs (they're append-only, so overwrite doesn't apply)
      await this.auditLogger.log({
        event: logEntry.event,
        userId: logEntry.userId,
        username: logEntry.username,
        ip: logEntry.ip,
        userAgent: logEntry.userAgent,
        provider: logEntry.provider,
        external_id: logEntry.external_id,
        success: logEntry.success,
        error: logEntry.error,
        metadata: {
          ...logEntry.metadata,
          imported: true,
          originalTimestamp: logEntry.timestamp
        }
      });
      count++;
    }
    return count;
  }

  /**
   * Decrypt import data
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
   * Verify signature
   */
  async verifySignature(data, signature) {
    const keyStorage = new KeyStorage();
    await keyStorage.initialize();
    const signingKey = await keyStorage.getEncryptionKey('region-signing');

    // Recreate signature
    const dataString = JSON.stringify(data);
    const calculatedSignature = crypto.createHmac('sha256', signingKey).update(dataString).digest('hex');

    return calculatedSignature === signature;
  }

  /**
   * Count items in export data
   */
  countItems(data) {
    let count = 0;
    if (data.storage) count += Object.keys(data.storage).length;
    if (data.secrets) count += Object.keys(data.secrets).length;
    if (data.functions) count += Object.keys(data.functions).length;
    if (data.triggers) {
      if (data.triggers.http) count += data.triggers.http.length;
      if (data.triggers.queue) count += data.triggers.queue.length;
      if (data.triggers.cron) count += data.triggers.cron.length;
      if (data.triggers.kvWatch) count += data.triggers.kvWatch.length;
    }
    if (data.plugins) count += Object.keys(data.plugins).length;
    if (data.rbac) {
      if (data.rbac.users) count += Object.keys(data.rbac.users).length;
      if (data.rbac.roles) count += Object.keys(data.rbac.roles).length;
    }
    if (data.auditLogs) count += data.auditLogs.length;
    return count;
  }
}

// Singleton instance
let regionImporterInstance = null;

export function getRegionImporter() {
  if (!regionImporterInstance) {
    regionImporterInstance = new RegionImporter();
  }
  return regionImporterInstance;
}

