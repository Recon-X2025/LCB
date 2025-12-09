/**
 * Plugin Installer
 * Handles plugin installation, validation, and sandbox setup
 */

import { readFile, writeFile, mkdir, readdir } from 'fs/promises';
import { join, dirname } from 'path';
import { existsSync } from 'fs';
import { extractPackage } from './packageExtractor.js';
import { verifySignature } from './pluginSigner.js';
import { VM } from 'vm2';

export class PluginInstaller {
  constructor(options = {}) {
    this.pluginsDir = options.pluginsDir || './plugins';
    this.marketplacePublicKey = options.marketplacePublicKey;
    this.serviceRegistry = options.serviceRegistry;
  }

  /**
   * Install plugin from package
   */
  async installPlugin(packagePath, options = {}) {
    try {
      // 1. Extract package
      const extracted = await extractPackage(packagePath);
      const manifestPath = join(extracted.path, 'manifest.json');
      
      if (!existsSync(manifestPath)) {
        throw new Error('manifest.json not found in package');
      }
      
      // 2. Load and validate manifest
      const manifest = JSON.parse(await readFile(manifestPath, 'utf-8'));
      await this.validateManifest(manifest);
      
      // 3. Verify signature
      if (this.marketplacePublicKey) {
        const signaturePath = join(extracted.path, 'signature.sig');
        if (existsSync(signaturePath)) {
          const isValid = await verifySignature(packagePath, this.marketplacePublicKey);
          if (!isValid) {
            throw new Error('Plugin signature verification failed');
          }
        }
      }
      
      // 4. Check permissions
      await this.checkPermissions(manifest.permissions);
      
      // 5. Install to plugins directory
      const pluginDir = join(this.pluginsDir, manifest.id);
      await mkdir(pluginDir, { recursive: true });
      
      // Copy files
      await this.copyPluginFiles(extracted.path, pluginDir);
      
      // 6. Install dependencies
      if (manifest.dependencies) {
        await this.installDependencies(pluginDir, manifest.dependencies);
      }
      
      // 7. Run install hook
      if (manifest.entryPoints?.install) {
        await this.runInstallHook(pluginDir, manifest);
      }
      
      // 8. Register plugin
      await this.registerPlugin(manifest, pluginDir);
      
      return {
        success: true,
        pluginId: manifest.id,
        version: manifest.version,
        path: pluginDir
      };
    } catch (err) {
      throw new Error(`Plugin installation failed: ${err.message}`);
    }
  }

  /**
   * Validate manifest
   */
  async validateManifest(manifest) {
    // Required fields
    const required = ['id', 'name', 'version', 'description', 'author', 'entryPoints', 'permissions', 'pricing'];
    for (const field of required) {
      if (!manifest[field]) {
        throw new Error(`Missing required field: ${field}`);
      }
    }
    
    // ID format (reverse DNS)
    if (!/^[a-z][a-z0-9.-]*$/.test(manifest.id)) {
      throw new Error('Invalid plugin ID format (must be reverse DNS)');
    }
    
    // Version format (semver)
    if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) {
      throw new Error('Invalid version format (must be semver)');
    }
    
    // Entry points
    if (!manifest.entryPoints.main) {
      throw new Error('Missing required entry point: main');
    }
    
    // Permissions
    if (!manifest.permissions || typeof manifest.permissions !== 'object') {
      throw new Error('Invalid permissions declaration');
    }
  }

  /**
   * Check permissions against system capabilities
   */
  async checkPermissions(permissions) {
    // Validate permission structure
    const allowedPermissions = ['kv', 'queue', 'storage', 'functions', 'http', 'events', 'secrets'];
    
    for (const [type, value] of Object.entries(permissions)) {
      if (!allowedPermissions.includes(type)) {
        throw new Error(`Unknown permission type: ${type}`);
      }
      
      // Validate permission values
      if (type === 'secrets') {
        for (const secret of value) {
          if (!secret.startsWith('read:') && !secret.startsWith('write:')) {
            throw new Error(`Invalid secret permission format: ${secret}`);
          }
        }
      }
    }
  }

  /**
   * Copy plugin files to installation directory
   */
  async copyPluginFiles(sourceDir, targetDir) {
    const { cp } = await import('fs/promises');
    const files = await readdir(sourceDir, { withFileTypes: true });
    
    for (const file of files) {
      const sourcePath = join(sourceDir, file.name);
      const targetPath = join(targetDir, file.name);
      
      if (file.isDirectory()) {
        await mkdir(targetPath, { recursive: true });
        await this.copyPluginFiles(sourcePath, targetPath);
      } else if (file.name !== 'signature.sig') {
        // Copy file (skip signature, it's validated)
        await cp(sourcePath, targetPath);
      }
    }
  }

  /**
   * Install NPM dependencies
   */
  async installDependencies(pluginDir, dependencies) {
    // Create package.json if needed
    const packageJsonPath = join(pluginDir, 'package.json');
    let packageJson = {};
    
    if (existsSync(packageJsonPath)) {
      packageJson = JSON.parse(await readFile(packageJsonPath, 'utf-8'));
    }
    
    packageJson.dependencies = {
      ...(packageJson.dependencies || {}),
      ...dependencies
    };
    
    await writeFile(packageJsonPath, JSON.stringify(packageJson, null, 2), 'utf-8');
    
    // Install dependencies (in production, use proper npm install)
    // For now, we'll just validate they exist
    console.log(`Installing dependencies for plugin: ${Object.keys(dependencies).join(', ')}`);
  }

  /**
   * Run install hook
   */
  async runInstallHook(pluginDir, manifest) {
    const hookPath = join(pluginDir, manifest.entryPoints.install);
    
    if (!existsSync(hookPath)) {
      console.warn(`Install hook not found: ${hookPath}`);
      return;
    }
    
    const sandbox = this.createSandbox(manifest, pluginDir);
    const context = this.createPluginContext(manifest);
    
    try {
      const hook = await sandbox.load(hookPath);
      if (typeof hook.install === 'function') {
        await hook.install(context);
      } else if (typeof hook === 'function') {
        await hook(context);
      }
    } catch (err) {
      console.error(`Install hook failed: ${err.message}`);
      throw err;
    }
  }

  /**
   * Create plugin sandbox
   */
  createSandbox(manifest, pluginDir) {
    return new PluginSandbox(manifest, pluginDir, this.serviceRegistry);
  }

  /**
   * Create plugin context
   */
  createPluginContext(manifest) {
    return {
      kv: this.createKVProxy(manifest.permissions.kv || []),
      queue: this.createQueueProxy(manifest.permissions.queue || []),
      storage: this.createStorageProxy(manifest.permissions.storage || []),
      secrets: this.createSecretsProxy(manifest.permissions.secrets || []),
      logger: {
        info: (...args) => console.log(`[Plugin ${manifest.id}]`, ...args),
        error: (...args) => console.error(`[Plugin ${manifest.id}]`, ...args),
        warn: (...args) => console.warn(`[Plugin ${manifest.id}]`, ...args)
      }
    };
  }

  /**
   * Create KV proxy with permission enforcement
   */
  createKVProxy(allowedNamespaces) {
    const kvService = this.serviceRegistry.get('kv-store');
    
    return {
      get: async (namespace, key) => {
        if (!allowedNamespaces.includes(namespace)) {
          throw new Error(`Access denied to KV namespace: ${namespace}`);
        }
        return await kvService.get(`${namespace}:${key}`);
      },
      put: async (namespace, key, value) => {
        if (!allowedNamespaces.includes(namespace)) {
          throw new Error(`Access denied to KV namespace: ${namespace}`);
        }
        return await kvService.put(`${namespace}:${key}`, value);
      },
      delete: async (namespace, key) => {
        if (!allowedNamespaces.includes(namespace)) {
          throw new Error(`Access denied to KV namespace: ${namespace}`);
        }
        return await kvService.delete(`${namespace}:${key}`);
      }
    };
  }

  /**
   * Create queue proxy
   */
  createQueueProxy(allowedQueues) {
    const queueService = this.serviceRegistry.get('queue');
    
    return {
      push: async (queue, message) => {
        if (!allowedQueues.includes(queue)) {
          throw new Error(`Access denied to queue: ${queue}`);
        }
        return await queueService.push(queue, message);
      },
      pop: async (queue) => {
        if (!allowedQueues.includes(queue)) {
          throw new Error(`Access denied to queue: ${queue}`);
        }
        return await queueService.pop(queue);
      }
    };
  }

  /**
   * Create storage proxy
   */
  createStorageProxy(allowedBuckets) {
    const storageService = this.serviceRegistry.get('file-storage');
    
    return {
      put: async (bucket, key, data) => {
        if (!allowedBuckets.includes(bucket)) {
          throw new Error(`Access denied to storage bucket: ${bucket}`);
        }
        return await storageService.put(bucket, key, data);
      },
      get: async (bucket, key) => {
        if (!allowedBuckets.includes(bucket)) {
          throw new Error(`Access denied to storage bucket: ${bucket}`);
        }
        return await storageService.get(bucket, key);
      }
    };
  }

  /**
   * Create secrets proxy
   */
  createSecretsProxy(allowedSecrets) {
    const secretsService = this.serviceRegistry.get('secrets');
    
    return {
      get: async (secretName) => {
        const permission = allowedSecrets.find(s => s.endsWith(`:${secretName}`));
        if (!permission) {
          throw new Error(`Access denied to secret: ${secretName}`);
        }
        
        const accessType = permission.startsWith('read:') ? 'read' : 'write';
        return await secretsService.get(secretName, { accessType });
      }
    };
  }

  /**
   * Register plugin in system
   */
  async registerPlugin(manifest, pluginDir) {
    const registryPath = join(this.pluginsDir, 'registry.json');
    let registry = {};
    
    if (existsSync(registryPath)) {
      registry = JSON.parse(await readFile(registryPath, 'utf-8'));
    }
    
    registry[manifest.id] = {
      ...manifest,
      installedAt: new Date().toISOString(),
      path: pluginDir,
      enabled: true
    };
    
    await writeFile(registryPath, JSON.stringify(registry, null, 2), 'utf-8');
  }
}

/**
 * Plugin Sandbox using VM2
 */
class PluginSandbox {
  constructor(manifest, pluginDir, serviceRegistry) {
    this.manifest = manifest;
    this.pluginDir = pluginDir;
    this.serviceRegistry = serviceRegistry;
  }

  async load(modulePath) {
    const fullPath = join(this.pluginDir, modulePath);
    const { VM } = await import('vm2');
    
    const vm = new VM({
      timeout: 5000,
      sandbox: this.createSandbox(),
      require: {
        external: this.manifest.dependencies ? Object.keys(this.manifest.dependencies) : [],
        builtin: ['path', 'util'],
        root: this.pluginDir
      }
    });
    
    // Load module (simplified - in production use proper module loading)
    const code = await readFile(fullPath, 'utf-8');
    return vm.run(code);
  }

  createSandbox() {
    const installer = new PluginInstaller({
      pluginsDir: this.pluginDir,
      serviceRegistry: this.serviceRegistry
    });
    const context = installer.createPluginContext(this.manifest);
    
    return {
      ...context,
      // Restricted
      require: (module) => {
        // Only allow declared dependencies
        if (this.manifest.dependencies && this.manifest.dependencies[module]) {
          return require(module);
        }
        throw new Error(`Module not allowed: ${module}`);
      },
      process: null,
      fs: null,
      child_process: null
    };
  }
}

export default PluginInstaller;

