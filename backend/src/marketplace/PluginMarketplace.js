/**
 * Plugin Marketplace
 * Phase 72: Plugin Marketplace
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class PluginMarketplace extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.plugins = new Map();
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    await this.loadPlugins();
    console.log('✓ Plugin Marketplace initialized');
  }
  
  async loadPlugins() {
    try {
      const keys = await this.storageManager.list('marketplace-plugin:');
      for (const key of keys) {
        const plugin = await this.storageManager.get(key);
        if (plugin) this.plugins.set(plugin.id, plugin);
      }
    } catch (err) {
      console.warn('Failed to load marketplace plugins:', err.message);
    }
  }
  
  async publishPlugin(spec) {
    const plugin = {
      id: spec.id,
      name: spec.name,
      version: spec.version,
      description: spec.description,
      author: spec.author,
      downloads: 0,
      rating: 0,
      reviews: [],
      publishedAt: new Date().toISOString(),
      ...spec
    };
    this.plugins.set(plugin.id, plugin);
    await this.storageManager.put(`marketplace-plugin:${plugin.id}`, plugin);
    this.emit('plugin:published', plugin);
    return plugin;
  }
  
  async listPlugins(filters = {}) {
    let plugins = Array.from(this.plugins.values());
    if (filters.category) plugins = plugins.filter(p => p.category === filters.category);
    return plugins.sort((a, b) => b.downloads - a.downloads);
  }
}

export function getPluginMarketplace() {
  if (!global.pluginMarketplaceInstance) {
    global.pluginMarketplaceInstance = new PluginMarketplace();
  }
  return global.pluginMarketplaceInstance;
}

