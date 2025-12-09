/**
 * Container Registry - Stores container metadata and state
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { addTenantPrefix } from '../auth/TenantIsolation.js';

export class ContainerRegistry {
  constructor() {
    this.storageManager = null;
    this.containers = new Map(); // In-memory cache: containerId -> container info
  }

  /**
   * Initialize registry
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    // Load existing containers from storage
    await this.loadContainers();
    
    console.log('✓ Container registry initialized');
  }

  /**
   * Load containers from storage
   */
  async loadContainers() {
    try {
      const keys = await this.storageManager.list('container.');
      for (const key of keys) {
        const container = await this.storageManager.get(key);
        if (container && container.id) {
          this.containers.set(container.id, container);
        }
      }
    } catch (err) {
      console.warn('Failed to load containers from storage:', err.message);
    }
  }

  /**
   * Register a container
   * @param {object} containerInfo - Container information
   * @returns {Promise<object>} - Registered container
   */
  async register(containerInfo) {
    const {
      id,
      name,
      image, // For now, this is just a reference to code/script
      command,
      env = {},
      workingDir,
      tenant = 'default',
      resourceLimits = {},
      status = 'created'
    } = containerInfo;

    const container = {
      id,
      name,
      image,
      command,
      env,
      workingDir,
      tenant,
      resourceLimits: {
        cpuPercent: resourceLimits.cpuPercent || 100,
        memoryMB: resourceLimits.memoryMB || 512,
        maxOldSpaceSize: resourceLimits.memoryMB || 512
      },
      status,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      pid: null,
      startedAt: null,
      stoppedAt: null
    };

    // Store in memory
    this.containers.set(id, container);

    // Persist to storage
    const storageKey = addTenantPrefix(`container.${id}`, tenant, 'containers');
    await this.storageManager.put(storageKey, container);

    return container;
  }

  /**
   * Get container by ID
   * @param {string} id - Container ID
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object|null>} - Container or null
   */
  async get(id, tenant = 'default') {
    // Check in-memory cache first
    const container = this.containers.get(id);
    if (container && container.tenant === tenant) {
      return container;
    }

    // Load from storage
    const storageKey = addTenantPrefix(`container.${id}`, tenant, 'containers');
    const stored = await this.storageManager.get(storageKey);
    
    if (stored) {
      this.containers.set(id, stored);
      return stored;
    }

    return null;
  }

  /**
   * List all containers for a tenant
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<Array>} - Array of containers
   */
  async list(tenant = 'default') {
    const prefix = addTenantPrefix('container.', tenant, 'containers');
    const keys = await this.storageManager.list(prefix);
    
    const containers = [];
    for (const key of keys) {
      const container = await this.storageManager.get(key);
      if (container) {
        containers.push(container);
      }
    }

    return containers;
  }

  /**
   * Update container
   * @param {string} id - Container ID
   * @param {string} tenant - Tenant identifier
   * @param {object} updates - Updates to apply
   * @returns {Promise<object>} - Updated container
   */
  async update(id, tenant, updates) {
    const container = await this.get(id, tenant);
    if (!container) {
      throw new Error(`Container ${id} not found`);
    }

    const updated = {
      ...container,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    // Update in-memory cache
    this.containers.set(id, updated);

    // Persist to storage
    const storageKey = addTenantPrefix(`container.${id}`, tenant, 'containers');
    await this.storageManager.put(storageKey, updated);

    return updated;
  }

  /**
   * Delete container
   * @param {string} id - Container ID
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<boolean>} - True if deleted
   */
  async delete(id, tenant = 'default') {
    const container = await this.get(id, tenant);
    if (!container) {
      return false;
    }

    // Remove from memory
    this.containers.delete(id);

    // Remove from storage
    const storageKey = addTenantPrefix(`container.${id}`, tenant, 'containers');
    await this.storageManager.delete(storageKey);

    return true;
  }

  /**
   * Get all containers (for admin/debugging)
   * @returns {Array} - All containers
   */
  getAll() {
    return Array.from(this.containers.values());
  }
}

// Singleton instance
let registryInstance = null;

/**
 * Get the global container registry instance
 * @returns {ContainerRegistry}
 */
export function getContainerRegistry() {
  if (!registryInstance) {
    registryInstance = new ContainerRegistry();
  }
  return registryInstance;
}

