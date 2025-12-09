/**
 * Plugin Lifecycle Manager
 * Handles plugin lifecycle hooks: install, enable, disable, uninstall, upgrade
 */

import { getStorageManager } from './storage/StorageManager.js';
import { getServiceRegistry } from './service-loader.js';

export class PluginLifecycle {
  constructor() {
    this.storageManager = null;
    this.serviceRegistry = null;
  }

  /**
   * Initialize lifecycle manager
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    this.serviceRegistry = getServiceRegistry();
  }

  /**
   * Create lifecycle context
   */
  createContext(pluginId, additionalData = {}) {
    return {
      pluginId,
      storage: this.storageManager,
      serviceRegistry: this.serviceRegistry,
      logger: {
        info: (msg) => console.log(`[Plugin ${pluginId}] ${msg}`),
        warn: (msg) => console.warn(`[Plugin ${pluginId}] ${msg}`),
        error: (msg) => console.error(`[Plugin ${pluginId}] ${msg}`)
      },
      ...additionalData
    };
  }

  /**
   * Execute install hook
   */
  async onInstall(pluginId, pluginPath, config = {}) {
    const plugin = await this.loadPlugin(pluginId, pluginPath);
    
    if (plugin && typeof plugin.onInstall === 'function') {
      const context = this.createContext(pluginId, {
        pluginPath,
        config
      });
      
      await plugin.onInstall(context);
      console.log(`✓ Plugin ${pluginId} install hook executed`);
    }
  }

  /**
   * Execute enable hook
   */
  async onEnable(pluginId, config = {}) {
    const plugin = await this.loadPlugin(pluginId);
    
    if (plugin && typeof plugin.onEnable === 'function') {
      const context = this.createContext(pluginId, {
        config
      });
      
      await plugin.onEnable(context);
      console.log(`✓ Plugin ${pluginId} enable hook executed`);
    }
  }

  /**
   * Execute disable hook
   */
  async onDisable(pluginId, config = {}) {
    const plugin = await this.loadPlugin(pluginId);
    
    if (plugin && typeof plugin.onDisable === 'function') {
      const context = this.createContext(pluginId, {
        config
      });
      
      await plugin.onDisable(context);
      console.log(`✓ Plugin ${pluginId} disable hook executed`);
    }
  }

  /**
   * Execute uninstall hook
   */
  async onUninstall(pluginId, pluginPath) {
    const plugin = await this.loadPlugin(pluginId, pluginPath);
    
    if (plugin && typeof plugin.onUninstall === 'function') {
      const context = this.createContext(pluginId, {
        pluginPath
      });
      
      await plugin.onUninstall(context);
      console.log(`✓ Plugin ${pluginId} uninstall hook executed`);
    }
  }

  /**
   * Execute upgrade hook
   */
  async onUpgrade(pluginId, oldVersion, newVersion, config = {}) {
    const plugin = await this.loadPlugin(pluginId);
    
    if (plugin && typeof plugin.onUpgrade === 'function') {
      const context = this.createContext(pluginId, {
        oldVersion,
        newVersion,
        config
      });
      
      await plugin.onUpgrade(context);
      console.log(`✓ Plugin ${pluginId} upgrade hook executed`);
    }
  }

  /**
   * Load plugin module
   */
  async loadPlugin(pluginId, pluginPath = null) {
    try {
      // Try to load from installed plugins
      if (!pluginPath) {
        const pluginConfig = await this.storageManager.get(`plugin:${pluginId}:config`);
        if (pluginConfig && pluginConfig.path) {
          pluginPath = pluginConfig.path;
        }
      }

      if (!pluginPath) {
        // Default plugin path
        pluginPath = `./plugins/${pluginId}`;
      }

      // Try to load as ES module
      try {
        const pluginModule = await import(`${pluginPath}/index.js`);
        return pluginModule;
      } catch (err) {
        // Try CommonJS
        const pluginModule = require(`${pluginPath}/index.js`);
        return pluginModule;
      }
    } catch (err) {
      console.warn(`Failed to load plugin ${pluginId}:`, err.message);
      return null;
    }
  }
}

// Singleton instance
let pluginLifecycleInstance = null;

/**
 * Get plugin lifecycle instance
 */
export function getPluginLifecycle() {
  if (!pluginLifecycleInstance) {
    pluginLifecycleInstance = new PluginLifecycle();
  }
  return pluginLifecycleInstance;
}

