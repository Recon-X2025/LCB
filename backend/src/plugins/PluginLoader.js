import { readdir, readFile, stat } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Plugin Loader - Loads plugins from /plugins directory
 */
export class PluginLoader {
  constructor(pluginsPath) {
    this.pluginsPath = pluginsPath || join(__dirname, '../../plugins');
    this.loadedPlugins = new Map();
  }

  /**
   * Load all plugins from plugins directory
   */
  async loadAll() {
    if (!existsSync(this.pluginsPath)) {
      console.log('Plugins directory does not exist, creating...');
      const { mkdir } = await import('fs/promises');
      await mkdir(this.pluginsPath, { recursive: true });
      return [];
    }

    const entries = await readdir(this.pluginsPath, { withFileTypes: true });
    const plugins = [];

    for (const entry of entries) {
      if (entry.isDirectory()) {
        try {
          const plugin = await this.loadPlugin(entry.name);
          if (plugin) {
            plugins.push(plugin);
            this.loadedPlugins.set(plugin.id, plugin);
          }
        } catch (err) {
          console.warn(`Failed to load plugin ${entry.name}:`, err.message);
        }
      }
    }

    return plugins;
  }

  /**
   * Load a single plugin
   */
  async loadPlugin(pluginDir) {
    const pluginPath = join(this.pluginsPath, pluginDir);
    const manifestPath = join(pluginPath, 'manifest.json');
    const indexPath = join(pluginPath, 'index.js');

    // Check if manifest exists (skip silently in test/CI environments)
    if (!existsSync(manifestPath)) {
      console.warn(`Skipping plugin ${pluginDir}: manifest.json not found`);
      return null;
    }

    // Read manifest
    const manifestContent = await readFile(manifestPath, 'utf-8');
    const manifest = JSON.parse(manifestContent);

    // Validate manifest
    this.validateManifest(manifest);

    // Load plugin module
    let pluginModule = null;
    if (existsSync(indexPath)) {
      pluginModule = await import(`file://${indexPath}`);
    }

    const plugin = {
      id: manifest.id || pluginDir,
      name: manifest.name,
      version: manifest.version,
      description: manifest.description || '',
      author: manifest.author || '',
      enabled: manifest.enabled !== false,
      path: pluginPath,
      manifest,
      module: pluginModule,
      // Contributions
      routes: manifest.contributions?.routes || [],
      widgets: manifest.contributions?.widgets || [],
      namespaces: manifest.contributions?.namespaces || [],
      cronJobs: manifest.contributions?.cronJobs || [],
      containers: manifest.contributions?.containers || []
    };

    console.log(`✓ Loaded plugin: ${plugin.name} (${plugin.id}) v${plugin.version}`);
    return plugin;
  }

  /**
   * Validate plugin manifest
   */
  validateManifest(manifest) {
    if (!manifest.name) {
      throw new Error('Plugin manifest must have a "name" field');
    }
    if (!manifest.version) {
      throw new Error('Plugin manifest must have a "version" field');
    }
  }

  /**
   * Get loaded plugin by ID
   */
  getPlugin(id) {
    return this.loadedPlugins.get(id);
  }

  /**
   * Get all loaded plugins
   */
  getAllPlugins() {
    return Array.from(this.loadedPlugins.values());
  }
}

