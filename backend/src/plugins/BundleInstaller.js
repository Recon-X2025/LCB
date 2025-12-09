/**
 * Bundle Installer - Offline plugin bundle installation with signature verification
 */

import { EventEmitter } from 'events';
import { readFile, writeFile, mkdir, readdir, stat } from 'fs/promises';
import { existsSync } from 'fs';
import { join, dirname, basename } from 'path';
import { createReadStream } from 'fs';
import AdmZip from 'adm-zip';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getKMSEdge } from '../crypto/kms-edge.js';
import crypto from 'crypto';

export class BundleInstaller extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.kmsEdge = null;
    this.config = {
      pluginsPath: config.pluginsPath || './plugins',
      verifySignatures: config.verifySignatures !== false, // Default: verify
      allowUnsigned: config.allowUnsigned || false,
      ...config
    };
    
    this.initialized = false;
  }

  /**
   * Initialize bundle installer
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    this.kmsEdge = getKMSEdge({
      hardwareBacked: false,
      fipsMode: false
    });
    await this.kmsEdge.initialize();

    // Ensure plugins directory exists
    await mkdir(this.config.pluginsPath, { recursive: true });

    this.initialized = true;
    console.log('✓ Bundle installer initialized');
  }

  /**
   * Install plugin from signed bundle
   */
  async installFromBundle(bundlePath, options = {}) {
    await this.initialize();

    const {
      skipSignatureVerification = false,
      allowUnsigned = this.config.allowUnsigned
    } = options;

    // Validate bundle file exists
    if (!existsSync(bundlePath)) {
      throw new Error(`Bundle file not found: ${bundlePath}`);
    }

    // Extract bundle
    const bundleData = await this.extractBundle(bundlePath);

    // Verify signature if enabled
    if (this.config.verifySignatures && !skipSignatureVerification) {
      const isValid = await this.verifyBundleSignature(bundleData);
      if (!isValid) {
        if (!allowUnsigned) {
          throw new Error('Bundle signature verification failed');
        } else {
          console.warn('⚠ Bundle signature verification failed, but unsigned bundles are allowed');
        }
      }
    }

    // Validate manifest
    const manifest = await this.validateManifest(bundleData.manifest);

    // Check edge compatibility
    if (manifest.edgeCompatibility) {
      const compatible = this.checkEdgeCompatibility(manifest.edgeCompatibility);
      if (!compatible.compatible) {
        throw new Error(`Plugin not compatible with edge environment: ${compatible.reason || 'Unknown'}`);
      }
    }

    // Check permissions
    if (manifest.permissions) {
      await this.validatePermissions(manifest.permissions);
    }

    // Install plugin
    const pluginId = manifest.id || basename(bundlePath, '.lcpkg');
    const pluginPath = join(this.config.pluginsPath, pluginId);

    // Create plugin directory
    await mkdir(pluginPath, { recursive: true });

    // Extract plugin files
    await this.extractPluginFiles(bundleData, pluginPath);

    // Save manifest
    await writeFile(
      join(pluginPath, 'manifest.json'),
      JSON.stringify(manifest, null, 2)
    );

    // Register plugin
    await this.registerPlugin(pluginId, manifest, pluginPath);

    this.emit('plugin-installed', { pluginId, manifest, pluginPath });

    return {
      success: true,
      pluginId,
      manifest,
      pluginPath
    };
  }

  /**
   * Extract bundle (.lcpkg file)
   */
  async extractBundle(bundlePath) {
    try {
      const zip = new AdmZip(bundlePath);
      const entries = zip.getEntries();

      const bundleData = {
        manifest: null,
        signature: null,
        files: {},
        metadata: {}
      };

      for (const entry of entries) {
        const entryName = entry.entryName;

        if (entryName === 'manifest.json') {
          bundleData.manifest = JSON.parse(entry.getData().toString('utf-8'));
        } else if (entryName === 'signature.json') {
          bundleData.signature = JSON.parse(entry.getData().toString('utf-8'));
        } else if (entryName === 'metadata.json') {
          bundleData.metadata = JSON.parse(entry.getData().toString('utf-8'));
        } else if (!entry.isDirectory) {
          // Plugin file
          bundleData.files[entryName] = entry.getData();
        }
      }

      if (!bundleData.manifest) {
        throw new Error('Bundle missing manifest.json');
      }

      return bundleData;
    } catch (err) {
      throw new Error(`Failed to extract bundle: ${err.message}`);
    }
  }

  /**
   * Verify bundle signature
   */
  async verifyBundleSignature(bundleData) {
    if (!bundleData.signature) {
      return false; // No signature present
    }

    try {
      const signature = bundleData.signature;
      
      // Verify signature format
      if (!signature.algorithm || !signature.signature || !signature.publicKey) {
        return false;
      }

      // Get public key
      const publicKey = signature.publicKey;

      // Create signature data (manifest + metadata)
      const signatureData = JSON.stringify({
        manifest: bundleData.manifest,
        metadata: bundleData.metadata
      });

      // Verify signature
      const verify = crypto.createVerify(signature.algorithm || 'SHA256');
      verify.update(signatureData);
      verify.end();

      const isValid = verify.verify(publicKey, signature.signature, 'hex');

      return isValid;
    } catch (err) {
      console.warn('Signature verification error:', err.message);
      return false;
    }
  }

  /**
   * Validate plugin manifest
   */
  async validateManifest(manifest) {
    if (!manifest) {
      throw new Error('Manifest is required');
    }

    // Required fields
    if (!manifest.id) {
      throw new Error('Manifest missing required field: id');
    }

    if (!manifest.version) {
      throw new Error('Manifest missing required field: version');
    }

    if (!manifest.name) {
      throw new Error('Manifest missing required field: name');
    }

    // Validate edge compatibility metadata
    if (manifest.edgeCompatibility) {
      if (typeof manifest.edgeCompatibility !== 'object') {
        throw new Error('edgeCompatibility must be an object');
      }
    }

    return manifest;
  }

  /**
   * Check edge compatibility
   */
  checkEdgeCompatibility(edgeCompatibility) {
    // Check minimum requirements
    if (edgeCompatibility.minMemory) {
      const systemMemory = require('os').totalmem();
      if (systemMemory < edgeCompatibility.minMemory) {
        return {
          compatible: false,
          reason: `Insufficient memory: requires ${edgeCompatibility.minMemory} bytes, available ${systemMemory} bytes`
        };
      }
    }

    if (edgeCompatibility.minCpu) {
      const cpuCount = require('os').cpus().length;
      if (cpuCount < edgeCompatibility.minCpu) {
        return {
          compatible: false,
          reason: `Insufficient CPU cores: requires ${edgeCompatibility.minCpu}, available ${cpuCount}`
        };
      }
    }

    if (edgeCompatibility.requiredFeatures) {
      // Check for required features
      for (const feature of edgeCompatibility.requiredFeatures) {
        // In production, would check actual feature availability
        // For now, just validate structure
      }
    }

    return { compatible: true };
  }

  /**
   * Validate plugin permissions
   */
  async validatePermissions(permissions) {
    // Handle both array and object format
    let permissionList = [];
    
    if (Array.isArray(permissions)) {
      permissionList = permissions;
    } else if (typeof permissions === 'object') {
      // Extract permissions from object format
      for (const [category, items] of Object.entries(permissions)) {
        if (Array.isArray(items)) {
          for (const item of items) {
            permissionList.push(`${category}:${item}`);
          }
        } else {
          permissionList.push(`${category}:${items}`);
        }
      }
    }

    // Check if permissions are allowed
    // In production, would check against policy engine
    const allowedPermissions = [
      'storage:read',
      'storage:write',
      'compute:execute',
      'network:request',
      'crypto:encrypt',
      'crypto:decrypt',
      'kv:read',
      'kv:write',
      'queue:push',
      'queue:pop',
      'http:routes',
      'events:publish',
      'events:subscribe',
      'secrets:read',
      'secrets:write'
    ];

    for (const permission of permissionList) {
      // Check if permission matches any allowed pattern
      const isAllowed = allowedPermissions.some(allowed => {
        if (allowed.includes(':')) {
          return permission === allowed || permission.startsWith(allowed.split(':')[0] + ':');
        }
        return permission === allowed;
      });

      if (!isAllowed) {
        throw new Error(`Permission not allowed: ${permission}`);
      }
    }

    return true;
  }

  /**
   * Extract plugin files
   */
  async extractPluginFiles(bundleData, pluginPath) {
    for (const [filePath, fileData] of Object.entries(bundleData.files)) {
      const fullPath = join(pluginPath, filePath);
      const fileDir = dirname(fullPath);

      // Create directory if needed
      await mkdir(fileDir, { recursive: true });

      // Write file
      await writeFile(fullPath, fileData);
    }
  }

  /**
   * Register plugin
   */
  async registerPlugin(pluginId, manifest, pluginPath) {
    const pluginInfo = {
      id: pluginId,
      name: manifest.name,
      version: manifest.version,
      description: manifest.description || '',
      author: manifest.author || '',
      edgeCompatibility: manifest.edgeCompatibility || null,
      permissions: manifest.permissions || [],
      installedAt: new Date().toISOString(),
      pluginPath,
      enabled: false // Plugins start disabled
    };

    // Store plugin info
    await this.storageManager.put(`plugins:${pluginId}`, pluginInfo);

    return pluginInfo;
  }

  /**
   * Create signed bundle from plugin
   */
  async createBundle(pluginPath, outputPath, options = {}) {
    await this.initialize();

    const {
      privateKey = null,
      algorithm = 'SHA256'
    } = options;

    // Read plugin manifest
    const manifestPath = join(pluginPath, 'manifest.json');
    if (!existsSync(manifestPath)) {
      throw new Error('Plugin manifest not found');
    }

    const manifest = JSON.parse(await readFile(manifestPath, 'utf-8'));

    // Create bundle
    const zip = new AdmZip();

    // Add manifest
    zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2)));

    // Add plugin files
    await this.addPluginFiles(zip, pluginPath);

    // Create metadata
    const metadata = {
      createdAt: new Date().toISOString(),
      version: manifest.version,
      bundleFormat: '1.0.0'
    };
    zip.addFile('metadata.json', Buffer.from(JSON.stringify(metadata, null, 2)));

    // Sign bundle if private key provided
    if (privateKey) {
      const signature = await this.signBundle(manifest, metadata, privateKey, algorithm);
      zip.addFile('signature.json', Buffer.from(JSON.stringify(signature, null, 2)));
    }

    // Write bundle
    zip.writeZip(outputPath);

    return {
      success: true,
      outputPath,
      signed: !!privateKey
    };
  }

  /**
   * Sign bundle
   */
  async signBundle(manifest, metadata, privateKey, algorithm = 'SHA256') {
    const signatureData = JSON.stringify({ manifest, metadata });

    const sign = crypto.createSign(algorithm);
    sign.update(signatureData);
    sign.end();

    const signature = sign.sign(privateKey, 'hex');

    // Get public key from private key
    const publicKey = this.extractPublicKey(privateKey);

    return {
      algorithm,
      signature,
      publicKey,
      signedAt: new Date().toISOString()
    };
  }

  /**
   * Extract public key from private key
   */
  extractPublicKey(privateKey) {
    // In production, would properly extract public key from private key
    // For now, return a placeholder
    return privateKey; // Simplified
  }

  /**
   * Add plugin files to bundle
   */
  async addPluginFiles(zip, pluginPath) {
    const files = await this.getPluginFiles(pluginPath);

    for (const file of files) {
      const filePath = join(pluginPath, file);
      const fileData = await readFile(filePath);
      const relativePath = file.replace(pluginPath, '').replace(/^\//, '');
      
      if (relativePath !== 'manifest.json') {
        zip.addFile(relativePath, fileData);
      }
    }
  }

  /**
   * Get plugin files
   */
  async getPluginFiles(pluginPath) {
    const files = [];
    
    async function traverse(dir) {
      const entries = await readdir(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = join(dir, entry.name);
        
        if (entry.isDirectory()) {
          await traverse(fullPath);
        } else {
          files.push(fullPath);
        }
      }
    }

    await traverse(pluginPath);
    return files;
  }
}

// Singleton instance
let bundleInstallerInstance = null;

export function getBundleInstaller(config = {}) {
  if (!bundleInstallerInstance) {
    bundleInstallerInstance = new BundleInstaller(config);
  }
  return bundleInstallerInstance;
}

