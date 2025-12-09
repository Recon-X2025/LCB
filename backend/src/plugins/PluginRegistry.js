import { PluginLoader } from './PluginLoader.js';
import { EventEmitter } from 'events';

/**
 * Plugin Registry - Manages plugin lifecycle and contributions
 */
export class PluginRegistry extends EventEmitter {
  constructor(pluginsPath) {
    super();
    this.loader = new PluginLoader(pluginsPath);
    this.plugins = new Map();
    this.routes = new Map(); // route path -> plugin
    this.widgets = new Map(); // widget id -> plugin
    this.namespaces = new Map(); // namespace -> plugin
    this.cronJobs = new Map(); // job id -> { plugin, interval, handler }
    this.containers = new Map(); // container id -> { plugin, container }
  }

  /**
   * Initialize and load all plugins
   */
  async initialize() {
    const loadedPlugins = await this.loader.loadAll();
    
    for (const plugin of loadedPlugins) {
      if (plugin.enabled) {
        await this.enablePlugin(plugin);
      }
    }

    console.log(`✓ Plugin registry initialized: ${this.plugins.size} plugins loaded`);
    return this.plugins.size;
  }

  /**
   * Enable a plugin
   */
  async enablePlugin(plugin, tenant = 'default') {
    if (this.plugins.has(plugin.id)) {
      console.warn(`Plugin ${plugin.id} is already enabled`);
      return;
    }

    // Policy enforcement for plugin actions
    try {
      const { enforcePluginPolicy } = await import('../policy/PolicyEnforcement.js');
      await enforcePluginPolicy(tenant, plugin.id, 'enable', {
        user: {},
        tenant
      });
    } catch (err) {
      if (err.message.includes('denied by policy')) {
        throw err;
      }
      // Fail open on policy errors
    }

    try {
      // Call plugin's onEnable if available
      if (plugin.module && typeof plugin.module.onEnable === 'function') {
        await plugin.module.onEnable();
      }

      // Register contributions
      this.registerRoutes(plugin);
      this.registerWidgets(plugin);
      this.registerNamespaces(plugin);
      this.registerCronJobs(plugin);
      this.registerContainers(plugin);

      this.plugins.set(plugin.id, plugin);
      this.emit('plugin-enabled', { pluginId: plugin.id });

      console.log(`✓ Enabled plugin: ${plugin.name}`);
    } catch (err) {
      console.error(`Failed to enable plugin ${plugin.id}:`, err);
      throw err;
    }
  }

  /**
   * Disable a plugin
   */
  async disablePlugin(pluginId, tenant = 'default') {
    // Policy enforcement for plugin actions
    try {
      const { enforcePluginPolicy } = await import('../policy/PolicyEnforcement.js');
      await enforcePluginPolicy(tenant, pluginId, 'disable', {
        user: {},
        tenant
      });
    } catch (err) {
      if (err.message.includes('denied by policy')) {
        throw err;
      }
      // Fail open on policy errors
    }

    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`);
    }

    try {
      // Call plugin's onDisable if available
      if (plugin.module && typeof plugin.module.onDisable === 'function') {
        await plugin.module.onDisable();
      }

      // Unregister contributions
      this.unregisterRoutes(plugin);
      this.unregisterWidgets(plugin);
      this.unregisterNamespaces(plugin);
      this.unregisterCronJobs(plugin);
      this.unregisterContainers(plugin);

      this.plugins.delete(pluginId);
      this.emit('plugin-disabled', { pluginId });

      console.log(`✓ Disabled plugin: ${plugin.name}`);
    } catch (err) {
      console.error(`Failed to disable plugin ${pluginId}:`, err);
      throw err;
    }
  }

  /**
   * Register HTTP routes from plugin
   */
  registerRoutes(plugin) {
    for (const route of plugin.routes) {
      const routeKey = `${route.method}:${route.path}`;
      this.routes.set(routeKey, { plugin, route });
      console.log(`  → Registered route: ${route.method} ${route.path}`);
    }
  }

  /**
   * Unregister routes
   */
  unregisterRoutes(plugin) {
    for (const [key, value] of this.routes.entries()) {
      if (value.plugin.id === plugin.id) {
        this.routes.delete(key);
      }
    }
  }

  /**
   * Register dashboard widgets
   */
  registerWidgets(plugin) {
    for (const widget of plugin.widgets) {
      this.widgets.set(widget.id, { plugin, widget });
      console.log(`  → Registered widget: ${widget.id}`);
    }
  }

  /**
   * Unregister widgets
   */
  unregisterWidgets(plugin) {
    for (const [key, value] of this.widgets.entries()) {
      if (value.plugin.id === plugin.id) {
        this.widgets.delete(key);
      }
    }
  }

  /**
   * Register KV namespaces
   */
  registerNamespaces(plugin) {
    for (const namespace of plugin.namespaces) {
      this.namespaces.set(namespace, { plugin });
      console.log(`  → Registered namespace: ${namespace}`);
    }
  }

  /**
   * Unregister namespaces
   */
  unregisterNamespaces(plugin) {
    for (const [key, value] of this.namespaces.entries()) {
      if (value.plugin.id === plugin.id) {
        this.namespaces.delete(key);
      }
    }
  }

  /**
   * Register cron jobs
   */
  registerCronJobs(plugin) {
    for (const cronJob of plugin.cronJobs) {
      const jobId = `${plugin.id}:${cronJob.id}`;
      
      // Create interval handler
      const handler = async () => {
        try {
          if (plugin.module && plugin.module[cronJob.handler]) {
            await plugin.module[cronJob.handler]();
          }
        } catch (err) {
          console.error(`Error in cron job ${jobId}:`, err);
        }
      };

      // Start cron job
      const interval = setInterval(handler, cronJob.interval * 1000);
      
      this.cronJobs.set(jobId, {
        plugin,
        cronJob,
        interval,
        handler
      });

      console.log(`  → Registered cron job: ${cronJob.id} (every ${cronJob.interval}s)`);
    }
  }

  /**
   * Unregister cron jobs
   */
  unregisterCronJobs(plugin) {
    for (const [key, value] of this.cronJobs.entries()) {
      if (value.plugin.id === plugin.id) {
        clearInterval(value.interval);
        this.cronJobs.delete(key);
      }
    }
  }

  /**
   * Register containers
   */
  registerContainers(plugin) {
    if (!plugin.containers || !Array.isArray(plugin.containers)) {
      return;
    }
    for (const container of plugin.containers) {
      const containerId = `${plugin.id}:${container.name || container.id}`;
      this.containers.set(containerId, { plugin, container });
      console.log(`  → Registered container: ${container.name || container.id}`);
    }
  }

  /**
   * Unregister containers
   */
  unregisterContainers(plugin) {
    for (const [key, value] of this.containers.entries()) {
      if (value.plugin.id === plugin.id) {
        this.containers.delete(key);
      }
    }
  }

  /**
   * Get all containers
   */
  getContainers() {
    return Array.from(this.containers.values()).map(({ plugin, container }) => ({
      ...container,
      pluginId: plugin.id,
      pluginName: plugin.name
    }));
  }

  /**
   * Get all plugins
   */
  getAllPlugins() {
    return Array.from(this.plugins.values()).map(plugin => ({
      id: plugin.id,
      name: plugin.name,
      version: plugin.version,
      description: plugin.description,
      author: plugin.author,
      enabled: plugin.enabled,
      contributions: {
        routes: plugin.routes.length,
        widgets: plugin.widgets.length,
        namespaces: plugin.namespaces.length,
        cronJobs: plugin.cronJobs.length,
        containers: plugin.containers?.length || 0
      }
    }));
  }

  /**
   * Get plugin by ID
   */
  getPlugin(id) {
    return this.plugins.get(id);
  }

  /**
   * Get all registered routes
   */
  getRoutes() {
    return Array.from(this.routes.values());
  }

  /**
   * Get all widgets
   */
  getWidgets() {
    return Array.from(this.widgets.values()).map(({ plugin, widget }) => ({
      ...widget,
      pluginId: plugin.id,
      pluginName: plugin.name
    }));
  }

  /**
   * Get all namespaces
   */
  getNamespaces() {
    return Array.from(this.namespaces.keys());
  }

  /**
   * Get all cron jobs
   */
  getCronJobs() {
    return Array.from(this.cronJobs.values()).map(({ plugin, cronJob }) => ({
      id: cronJob.id,
      pluginId: plugin.id,
      pluginName: plugin.name,
      interval: cronJob.interval,
      description: cronJob.description
    }));
  }

  /**
   * Reload plugins (useful after installation)
   */
  async reload() {
    // Disable all current plugins
    const pluginIds = Array.from(this.plugins.keys());
    for (const pluginId of pluginIds) {
      try {
        await this.disablePlugin(pluginId);
      } catch (err) {
        console.warn(`Failed to disable plugin ${pluginId} during reload:`, err);
      }
    }

    // Clear maps
    this.plugins.clear();
    this.routes.clear();
    this.widgets.clear();
    this.namespaces.clear();
    this.cronJobs.clear();
    this.containers.clear();

    // Reload from disk
    await this.initialize();
  }
}

// Singleton instance
let pluginRegistryInstance = null;

/**
 * Get or create plugin registry instance
 */
export function getPluginRegistry() {
  return pluginRegistryInstance;
}

/**
 * Initialize plugin registry
 */
export async function initializePluginRegistry(pluginsPath) {
  if (!pluginRegistryInstance) {
    pluginRegistryInstance = new PluginRegistry(pluginsPath);
    await pluginRegistryInstance.initialize();
  }
  return pluginRegistryInstance;
}

