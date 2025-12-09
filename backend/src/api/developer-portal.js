/**
 * Developer Portal
 * Phase 75: API Gateway & Developer Portal
 */

import { getStorageManager } from '../core/storage/StorageManager.js';

export class DeveloperPortal {
  constructor() {
    this.storageManager = null;
    this.apiDocs = new Map();
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    await this.loadAPIDocs();
    console.log('✓ Developer Portal initialized');
  }
  
  async loadAPIDocs() {
    try {
      const keys = await this.storageManager.list('api-doc:');
      for (const key of keys) {
        const doc = await this.storageManager.get(key);
        if (doc) this.apiDocs.set(doc.endpoint, doc);
      }
    } catch (err) {
      console.warn('Failed to load API docs:', err.message);
    }
  }
  
  async registerEndpoint(spec) {
    const doc = {
      endpoint: spec.endpoint,
      method: spec.method,
      version: spec.version || 'v1',
      description: spec.description,
      parameters: spec.parameters || [],
      examples: spec.examples || [],
      ...spec
    };
    this.apiDocs.set(`${spec.method}:${spec.endpoint}`, doc);
    await this.storageManager.put(`api-doc:${doc.endpoint}`, doc);
    return doc;
  }
  
  async listEndpoints(filters = {}) {
    let docs = Array.from(this.apiDocs.values());
    if (filters.version) docs = docs.filter(d => d.version === filters.version);
    return docs;
  }
}

export function getDeveloperPortal() {
  if (!global.developerPortalInstance) {
    global.developerPortalInstance = new DeveloperPortal();
  }
  return global.developerPortalInstance;
}

