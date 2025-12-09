/**
 * Package Registry - Manages installed packages and their metadata
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { addTenantPrefix } from '../auth/TenantIsolation.js';
import { readFile, existsSync } from 'fs';
import { join } from 'path';
import { promisify } from 'util';

const readFileAsync = promisify(readFile);

export class PackageRegistry {
  constructor() {
    this.storageManager = null;
    this.packages = new Map(); // In-memory cache: packageName -> package info
    this.packagesPath = './packages'; // Where packages are installed
  }

  /**
   * Initialize registry
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    // Load existing packages from storage
    await this.loadPackages();
    
    console.log('✓ Package registry initialized');
  }

  /**
   * Load packages from storage
   */
  async loadPackages() {
    try {
      const keys = await this.storageManager.list('package.');
      for (const key of keys) {
        const pkg = await this.storageManager.get(key);
        if (pkg && pkg.name) {
          this.packages.set(pkg.name, pkg);
        }
      }
    } catch (err) {
      console.warn('Failed to load packages from storage:', err.message);
    }
  }

  /**
   * Register a package
   * @param {object} packageInfo - Package information
   * @returns {Promise<object>} - Registered package
   */
  async register(packageInfo) {
    const {
      name,
      version,
      path,
      exports = {},
      enabled = true,
      tenant = 'default'
    } = packageInfo;

    if (!name || !version || !path) {
      throw new Error('Package name, version, and path are required');
    }

    const pkg = {
      name,
      version,
      path,
      exports: {
        lib: exports.lib || [],
        functions: exports.functions || [],
        widgets: exports.widgets || [],
        routes: exports.routes || []
      },
      enabled,
      tenant,
      installedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // Store in memory
    this.packages.set(name, pkg);

    // Persist to storage
    const storageKey = addTenantPrefix(`package.${name}`, tenant, 'packages');
    await this.storageManager.put(storageKey, pkg);

    return pkg;
  }

  /**
   * Get package by name
   * @param {string} name - Package name
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object|null>} - Package or null
   */
  async get(name, tenant = 'default') {
    // Check in-memory cache first
    const pkg = this.packages.get(name);
    if (pkg && pkg.tenant === tenant) {
      return pkg;
    }

    // Load from storage
    const storageKey = addTenantPrefix(`package.${name}`, tenant, 'packages');
    const stored = await this.storageManager.get(storageKey);
    
    if (stored) {
      this.packages.set(name, stored);
      return stored;
    }

    return null;
  }

  /**
   * List all packages for a tenant
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<Array>} - Array of packages
   */
  async list(tenant = 'default') {
    const prefix = addTenantPrefix('package.', tenant, 'packages');
    const keys = await this.storageManager.list(prefix);
    
    const packages = [];
    for (const key of keys) {
      const pkg = await this.storageManager.get(key);
      if (pkg) {
        packages.push(pkg);
      }
    }

    return packages;
  }

  /**
   * Update package
   * @param {string} name - Package name
   * @param {string} tenant - Tenant identifier
   * @param {object} updates - Updates to apply
   * @returns {Promise<object>} - Updated package
   */
  async update(name, tenant, updates) {
    const pkg = await this.get(name, tenant);
    if (!pkg) {
      throw new Error(`Package ${name} not found`);
    }

    const updated = {
      ...pkg,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    // Update in-memory cache
    this.packages.set(name, updated);

    // Persist to storage
    const storageKey = addTenantPrefix(`package.${name}`, tenant, 'packages');
    await this.storageManager.put(storageKey, updated);

    return updated;
  }

  /**
   * Enable a package
   * @param {string} name - Package name
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Updated package
   */
  async enable(name, tenant = 'default') {
    return await this.update(name, tenant, { enabled: true });
  }

  /**
   * Disable a package
   * @param {string} name - Package name
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Updated package
   */
  async disable(name, tenant = 'default') {
    return await this.update(name, tenant, { enabled: false });
  }

  /**
   * Remove a package
   * @param {string} name - Package name
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<boolean>} - True if removed
   */
  async remove(name, tenant = 'default') {
    const pkg = await this.get(name, tenant);
    if (!pkg) {
      return false;
    }

    // Remove from memory
    this.packages.delete(name);

    // Remove from storage
    const storageKey = addTenantPrefix(`package.${name}`, tenant, 'packages');
    await this.storageManager.delete(storageKey);

    return true;
  }

  /**
   * Get all packages (for admin/debugging)
   * @returns {Array} - All packages
   */
  getAll() {
    return Array.from(this.packages.values());
  }

  /**
   * Check if package is installed
   * @param {string} name - Package name
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<boolean>}
   */
  async has(name, tenant = 'default') {
    const pkg = await this.get(name, tenant);
    return pkg !== null;
  }
}

// Singleton instance
let registryInstance = null;

/**
 * Get the global package registry instance
 * @returns {PackageRegistry}
 */
export function getPackageRegistry() {
  if (!registryInstance) {
    registryInstance = new PackageRegistry();
  }
  return registryInstance;
}

