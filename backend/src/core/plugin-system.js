/**
 * Plugin System
 * Handles plugin registration, enable/disable, and configuration schema
 */

const pluginRegistry = new Map();
const pluginConfigs = new Map();

/**
 * Register a plugin
 * @param {string} id - Plugin identifier
 * @param {Object} plugin - Plugin object with metadata and handlers
 * @param {Object} configSchema - JSON schema for plugin configuration
 */
export function registerPlugin(id, plugin, configSchema = {}) {
  if (pluginRegistry.has(id)) {
    throw new Error(`Plugin ${id} is already registered`);
  }
  
  const pluginEntry = {
    id,
    name: plugin.name || id,
    description: plugin.description || '',
    version: plugin.version || '1.0.0',
    enabled: false,
    config: {},
    configSchema,
    handlers: plugin.handlers || {},
    metadata: plugin.metadata || {}
  };
  
  pluginRegistry.set(id, pluginEntry);
  console.log(`✓ Registered plugin: ${id}`);
  
  return pluginEntry;
}

/**
 * Get plugin by ID
 */
export function getPlugin(id) {
  return pluginRegistry.get(id);
}

/**
 * Get all plugins
 */
export function getAllPlugins() {
  return Array.from(pluginRegistry.values()).map(plugin => ({
    id: plugin.id,
    name: plugin.name,
    description: plugin.description,
    version: plugin.version,
    enabled: plugin.enabled
  }));
}

/**
 * Enable a plugin
 */
export async function enablePlugin(id, config = {}) {
  const plugin = pluginRegistry.get(id);
  
  if (!plugin) {
    throw new Error(`Plugin ${id} not found`);
  }
  
  // Validate config against schema if provided
  if (plugin.configSchema && Object.keys(plugin.configSchema).length > 0) {
    // Basic validation - can be extended with JSON schema validator
    validateConfig(config, plugin.configSchema);
  }
  
  plugin.enabled = true;
  plugin.config = { ...plugin.config, ...config };
  pluginConfigs.set(id, plugin.config);
  
  // Execute enable lifecycle hook
  try {
    const { getPluginLifecycle } = await import('./PluginLifecycle.js');
    const lifecycle = getPluginLifecycle();
    await lifecycle.initialize();
    await lifecycle.onEnable(id, config);
  } catch (err) {
    console.warn(`Failed to execute enable hook for plugin ${id}:`, err.message);
  }
  
  // Call onEnable handler if available (legacy)
  if (plugin.handlers.onEnable) {
    plugin.handlers.onEnable(plugin.config);
  }
  
  console.log(`✓ Enabled plugin: ${id}`);
  return plugin;
}

/**
 * Disable a plugin
 */
export async function disablePlugin(id) {
  const plugin = pluginRegistry.get(id);
  
  if (!plugin) {
    throw new Error(`Plugin ${id} not found`);
  }
  
  plugin.enabled = false;
  
  // Execute disable lifecycle hook
  try {
    const { getPluginLifecycle } = await import('./PluginLifecycle.js');
    const lifecycle = getPluginLifecycle();
    await lifecycle.initialize();
    await lifecycle.onDisable(id, plugin.config);
  } catch (err) {
    console.warn(`Failed to execute disable hook for plugin ${id}:`, err.message);
  }
  
  // Call onDisable handler if available (legacy)
  if (plugin.handlers.onDisable) {
    plugin.handlers.onDisable(plugin.config);
  }
  
  console.log(`✓ Disabled plugin: ${id}`);
  return plugin;
}

/**
 * Validate configuration against schema
 */
function validateConfig(config, schema) {
  // Basic validation - can be extended with ajv or similar
  for (const [key, value] of Object.entries(schema)) {
    if (value.required && !(key in config)) {
      throw new Error(`Required config key '${key}' is missing`);
    }
    
    if (key in config) {
      const configValue = config[key];
      if (value.type && typeof configValue !== value.type) {
        throw new Error(`Config key '${key}' must be of type ${value.type}`);
      }
    }
  }
}

/**
 * Get plugin configuration
 */
export function getPluginConfig(id) {
  return pluginConfigs.get(id) || {};
}

