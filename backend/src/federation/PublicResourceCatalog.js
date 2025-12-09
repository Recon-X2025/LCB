/**
 * Public Resource Catalog - Manages public resources across federated regions
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getFederationManager } from './FederationManager.js';

export class PublicResourceCatalog extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.federationManager = null;
    this.publicResources = new Map(); // resourceId -> resource
    this.remoteCatalogs = new Map(); // regionId -> catalog
    this.initialized = false;
  }

  /**
   * Initialize catalog
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    this.federationManager = getFederationManager();
    await this.federationManager.initialize();

    // Load public resources
    await this.loadPublicResources();

    this.initialized = true;
    console.log('✓ Public resource catalog initialized');
  }

  /**
   * Load public resources from storage
   */
  async loadPublicResources() {
    try {
      const resources = await this.storageManager.get('federation:public-resources') || {};
      for (const [resourceId, resourceData] of Object.entries(resources)) {
        this.publicResources.set(resourceId, resourceData);
      }
    } catch (err) {
      console.warn('Failed to load public resources:', err.message);
    }
  }

  /**
   * Save public resources to storage
   */
  async savePublicResources() {
    const resources = {};
    for (const [resourceId, resourceData] of this.publicResources.entries()) {
      resources[resourceId] = resourceData;
    }
    await this.storageManager.put('federation:public-resources', resources);
  }

  /**
   * Publish a function as public
   */
  async publishFunction(functionId, functionData, options = {}) {
    await this.initialize();

    const resource = {
      id: `function:${functionId}`,
      type: 'function',
      functionId,
      name: functionData.name || functionId,
      description: functionData.description || '',
      language: functionData.language || 'javascript',
      code: functionData.code,
      metadata: functionData.metadata || {},
      publishedAt: new Date().toISOString(),
      publishedBy: options.publishedBy || 'system',
      region: 'local-region',
      visibility: 'public'
    };

    this.publicResources.set(resource.id, resource);
    await this.savePublicResources();

    this.emit('resource-published', resource);

    return resource;
  }

  /**
   * Publish a plugin as public
   */
  async publishPlugin(pluginId, pluginData, options = {}) {
    await this.initialize();

    const resource = {
      id: `plugin:${pluginId}`,
      type: 'plugin',
      pluginId,
      name: pluginData.name || pluginId,
      description: pluginData.description || '',
      version: pluginData.version || '1.0.0',
      manifest: pluginData.manifest || {},
      publishedAt: new Date().toISOString(),
      publishedBy: options.publishedBy || 'system',
      region: 'local-region',
      visibility: 'public'
    };

    this.publicResources.set(resource.id, resource);
    await this.savePublicResources();

    this.emit('resource-published', resource);

    return resource;
  }

  /**
   * Publish an API endpoint as public
   */
  async publishAPI(apiId, apiData, options = {}) {
    await this.initialize();

    const resource = {
      id: `api:${apiId}`,
      type: 'api',
      apiId,
      path: apiData.path,
      method: apiData.method || 'GET',
      description: apiData.description || '',
      parameters: apiData.parameters || {},
      responseSchema: apiData.responseSchema || {},
      publishedAt: new Date().toISOString(),
      publishedBy: options.publishedBy || 'system',
      region: 'local-region',
      visibility: 'public'
    };

    this.publicResources.set(resource.id, resource);
    await this.savePublicResources();

    this.emit('resource-published', resource);

    return resource;
  }

  /**
   * Unpublish a resource
   */
  async unpublishResource(resourceId) {
    await this.initialize();

    if (!this.publicResources.has(resourceId)) {
      throw new Error(`Resource ${resourceId} not found`);
    }

    this.publicResources.delete(resourceId);
    await this.savePublicResources();

    this.emit('resource-unpublished', { resourceId });

    return { success: true };
  }

  /**
   * Get local public resources
   */
  async getLocalResources(type = null) {
    await this.initialize();

    let resources = Array.from(this.publicResources.values());

    if (type) {
      resources = resources.filter(r => r.type === type);
    }

    return resources;
  }

  /**
   * Discover resources from federated regions
   */
  async discoverRemoteResources(regionId = null, type = null) {
    await this.initialize();

    const regions = regionId
      ? [await this.federationManager.getRegion(regionId)].filter(Boolean)
      : await this.federationManager.listRegions();

    const allResources = [];

    for (const region of regions) {
      if (region.status !== 'connected') continue;

      try {
        const response = await fetch(`${region.url}/api/federation/catalog`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json'
          },
          timeout: 5000
        });

        if (response.ok) {
          const catalog = await response.json();
          const resources = catalog.resources || [];

          // Add region info to resources
          const regionResources = resources.map(resource => ({
            ...resource,
            remoteRegion: region.id,
            remoteUrl: region.url
          }));

          allResources.push(...regionResources);
        }
      } catch (err) {
        console.warn(`Failed to discover resources from ${region.id}:`, err.message);
      }
    }

    if (type) {
      return allResources.filter(r => r.type === type);
    }

    return allResources;
  }

  /**
   * Get catalog (for API endpoint)
   */
  async getCatalog() {
    await this.initialize();

    const resources = await this.getLocalResources();
    return {
      region: 'local-region',
      resources,
      count: resources.length,
      updatedAt: new Date().toISOString()
    };
  }

  /**
   * Search resources across all regions
   */
  async searchResources(query, type = null) {
    await this.initialize();

    const localResources = await this.getLocalResources(type);
    const remoteResources = await this.discoverRemoteResources(null, type);

    const allResources = [...localResources, ...remoteResources];

    // Simple text search
    if (!query) {
      return allResources;
    }

    const queryLower = query.toLowerCase();
    return allResources.filter(resource => {
      const searchableText = [
        resource.name,
        resource.description,
        resource.id
      ].join(' ').toLowerCase();

      return searchableText.includes(queryLower);
    });
  }
}

// Singleton instance
let publicResourceCatalogInstance = null;

export function getPublicResourceCatalog() {
  if (!publicResourceCatalogInstance) {
    publicResourceCatalogInstance = new PublicResourceCatalog();
  }
  return publicResourceCatalogInstance;
}

