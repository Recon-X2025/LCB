/**
 * Sample Logger Plugin
 * Example plugin for Cloud in a Box marketplace
 */

export default {
  name: 'sample-logger',
  version: '1.0.0',
  description: 'A sample logging plugin that demonstrates plugin capabilities',
  
  // Plugin lifecycle hooks
  async onInstall(context) {
    console.log('[sample-logger] Plugin installed');
    // Initialize plugin resources
  },
  
  async onUninstall(context) {
    console.log('[sample-logger] Plugin uninstalled');
    // Cleanup plugin resources
  },
  
  async onEnable(context) {
    console.log('[sample-logger] Plugin enabled');
  },
  
  async onDisable(context) {
    console.log('[sample-logger] Plugin disabled');
  },
  
  // Plugin functionality
  handlers: {
    // Intercept log messages
    async logMessage(event, context) {
      const { level, message, metadata } = event;
      
      // Log to custom destination
      console.log(`[${level}] ${message}`, metadata);
      
      // Store in KV store
      const kv = context.services.kvStore;
      await kv.set(`logs:${Date.now()}`, {
        level,
        message,
        metadata,
        timestamp: new Date().toISOString()
      });
      
      return { success: true };
    }
  },
  
  // API endpoints
  routes: [
    {
      method: 'GET',
      path: '/sample-logger/logs',
      handler: async (request, context) => {
        const kv = context.services.kvStore;
        // Return recent logs
        return { logs: [] };
      }
    }
  ]
};

