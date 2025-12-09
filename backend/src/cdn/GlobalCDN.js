/**
 * Global Content Delivery Network
 * Phase 98: Global Content Delivery Network
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class GlobalCDN extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.edgeNodes = new Map();
    this.cache = new Map();
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    console.log('✓ Global CDN initialized');
  }
  
  async registerEdgeNode(nodeSpec) {
    const node = {
      id: nodeSpec.id,
      location: nodeSpec.location,
      latency: nodeSpec.latency || 0,
      registeredAt: new Date().toISOString(),
      ...nodeSpec
    };
    this.edgeNodes.set(node.id, node);
    await this.storageManager.put(`cdn-node:${node.id}`, node);
    this.emit('node:registered', node);
    return node;
  }
  
  async cacheContent(contentId, content, ttl = 3600) {
    this.cache.set(contentId, {
      content,
      cachedAt: Date.now(),
      ttl
    });
    return { success: true, contentId };
  }
  
  async getContent(contentId) {
    const cached = this.cache.get(contentId);
    if (cached && (Date.now() - cached.cachedAt) < cached.ttl * 1000) {
      return { cached: true, content: cached.content };
    }
    return { cached: false };
  }
  
  async getAverageLatency() {
    const nodes = Array.from(this.edgeNodes.values());
    if (nodes.length === 0) return 0;
    const total = nodes.reduce((sum, n) => sum + n.latency, 0);
    return total / nodes.length;
  }
}

export function getGlobalCDN() {
  if (!global.globalCDNInstance) {
    global.globalCDNInstance = new GlobalCDN();
  }
  return global.globalCDNInstance;
}

