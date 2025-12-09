/**
 * Edge Computing Expansion
 * Phase 82: Edge Computing Expansion
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class EdgeExpansion extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.nodes = new Map();
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    await this.loadNodes();
    console.log('✓ Edge Expansion initialized');
  }
  
  async loadNodes() {
    try {
      const keys = await this.storageManager.list('edge-node:');
      for (const key of keys) {
        const node = await this.storageManager.get(key);
        if (node) this.nodes.set(node.id, node);
      }
    } catch (err) {
      console.warn('Failed to load edge nodes:', err.message);
    }
  }
  
  async registerNode(spec) {
    const node = {
      id: spec.id,
      name: spec.name,
      location: spec.location,
      offlineFirst: spec.offlineFirst || true,
      analytics: spec.analytics || false,
      createdAt: new Date().toISOString(),
      ...spec
    };
    this.nodes.set(node.id, node);
    await this.storageManager.put(`edge-node:${node.id}`, node);
    this.emit('node:registered', node);
    return node;
  }
  
  async listNodes() {
    return Array.from(this.nodes.values());
  }
  
  async getNodeCount() {
    return this.nodes.size;
  }
}

export function getEdgeExpansion() {
  if (!global.edgeExpansionInstance) {
    global.edgeExpansionInstance = new EdgeExpansion();
  }
  return global.edgeExpansionInstance;
}

