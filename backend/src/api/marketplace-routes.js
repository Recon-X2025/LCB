/**
 * Plugin Marketplace API Routes
 * Phase 72: Plugin Marketplace
 */

import { getPluginMarketplace } from '../marketplace/PluginMarketplace.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerMarketplaceRoutes(fastify) {
  const marketplace = getPluginMarketplace();
  marketplace.initialize().catch(err => console.error('Failed to initialize marketplace:', err));
  
  fastify.post('/api/marketplace/plugins', { preHandler: [authMiddleware, requirePermission('marketplace', 'write')] }, async (request, reply) => {
    try {
      const plugin = await marketplace.publishPlugin(request.body);
      return { success: true, plugin };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/marketplace/plugins', { preHandler: [authMiddleware, requirePermission('marketplace', 'read')] }, async (request, reply) => {
    try {
      const filters = { category: request.query.category };
      const plugins = await marketplace.listPlugins(filters);
      return { success: true, plugins, count: plugins.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Marketplace routes registered');
}

