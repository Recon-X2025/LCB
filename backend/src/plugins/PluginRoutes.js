import { getPluginRegistry } from './PluginRegistry.js';

/**
 * Register all plugin routes with Fastify
 */
export function registerPluginRoutes(fastify, pluginRegistry) {
  const routes = pluginRegistry.getRoutes();
  
  for (const { plugin, route } of routes) {
    try {
      const handler = plugin.module?.[route.handler];
      
      if (!handler || typeof handler !== 'function') {
        console.warn(`Handler ${route.handler} not found in plugin ${plugin.id}`);
        continue;
      }

      // Register route based on method
      switch (route.method.toUpperCase()) {
        case 'GET':
          fastify.get(route.path, handler);
          break;
        case 'POST':
          fastify.post(route.path, handler);
          break;
        case 'PUT':
          fastify.put(route.path, handler);
          break;
        case 'DELETE':
          fastify.delete(route.path, handler);
          break;
        case 'PATCH':
          fastify.patch(route.path, handler);
          break;
        default:
          console.warn(`Unsupported HTTP method: ${route.method}`);
      }
      
      console.log(`✓ Registered plugin route: ${route.method} ${route.path}`);
    } catch (err) {
      console.error(`Failed to register route for plugin ${plugin.id}:`, err);
    }
  }
}

