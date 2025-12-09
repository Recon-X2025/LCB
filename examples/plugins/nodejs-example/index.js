/**
 * Example Node.js Plugin
 */

export async function onInstall(context) {
  const { storage, pluginId, logger } = context;
  
  logger.info(`Installing plugin ${pluginId}`);
  
  // Create initial configuration
  await storage.put(`plugin:${pluginId}:config`, {
    enabled: false,
    settings: {
      message: 'Hello from plugin!'
    },
    version: '1.0.0'
  });
  
  logger.info(`Plugin ${pluginId} installed successfully`);
}

export async function onEnable(context) {
  const { serviceRegistry, pluginId, logger } = context;
  
  logger.info(`Enabling plugin ${pluginId}`);
  
  // Register a service
  await serviceRegistry.register({
    id: `${pluginId}-service`,
    name: 'Example Node.js Plugin Service',
    description: 'Example service from Node.js plugin',
    version: '1.0.0',
    start: async () => {
      logger.info('Example plugin service started');
      return { status: 'running' };
    },
    stop: async () => {
      logger.info('Example plugin service stopped');
      return { status: 'stopped' };
    }
  });
  
  logger.info(`Plugin ${pluginId} enabled successfully`);
}

export async function onDisable(context) {
  const { serviceRegistry, pluginId, logger } = context;
  
  logger.info(`Disabling plugin ${pluginId}`);
  
  // Stop and unregister service
  try {
    await serviceRegistry.stop(`${pluginId}-service`);
    await serviceRegistry.unregister(`${pluginId}-service`);
  } catch (err) {
    logger.warn(`Error stopping service: ${err.message}`);
  }
  
  logger.info(`Plugin ${pluginId} disabled successfully`);
}

export async function onUninstall(context) {
  const { storage, pluginId, logger } = context;
  
  logger.info(`Uninstalling plugin ${pluginId}`);
  
  // Delete all plugin data
  try {
    const keys = await storage.list(`plugin:${pluginId}:`);
    for (const key of keys) {
      await storage.delete(key);
    }
    logger.info(`Deleted ${keys.length} keys for plugin ${pluginId}`);
  } catch (err) {
    logger.warn(`Error cleaning up plugin data: ${err.message}`);
  }
  
  logger.info(`Plugin ${pluginId} uninstalled successfully`);
}

export async function onUpgrade(context) {
  const { storage, pluginId, oldVersion, newVersion, logger } = context;
  
  logger.info(`Upgrading plugin ${pluginId} from ${oldVersion} to ${newVersion}`);
  
  // Migrate configuration if needed
  const config = await storage.get(`plugin:${pluginId}:config`);
  if (config) {
    config.version = newVersion;
    await storage.put(`plugin:${pluginId}:config`, config);
  }
  
  logger.info(`Plugin ${pluginId} upgraded successfully`);
}

