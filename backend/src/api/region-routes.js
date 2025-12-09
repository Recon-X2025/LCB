/**
 * Multi-Region API Routes
 * Phase 71: Multi-Region Deployment
 */

import { getMultiRegionManager } from '../region/MultiRegionManager.js';
import { getRegionalLauncher } from '../region/RegionalLauncher.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerRegionRoutes(fastify) {
  const regionManager = getMultiRegionManager();
  const launcher = getRegionalLauncher();
  
  regionManager.initialize().catch(err => console.error('Failed to initialize region manager:', err));
  launcher.initialize().catch(err => console.error('Failed to initialize regional launcher:', err));
  
  fastify.post('/api/regions', { preHandler: [authMiddleware, requirePermission('regions', 'write')] }, async (request, reply) => {
    try {
      const region = await regionManager.createRegion(request.body);
      return { success: true, region };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/regions', { preHandler: [authMiddleware, requirePermission('regions', 'read')] }, async (request, reply) => {
    try {
      const regions = await regionManager.listRegions();
      return { success: true, regions, count: regions.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/regions/current', { preHandler: [authMiddleware, requirePermission('regions', 'write')] }, async (request, reply) => {
    try {
      const result = await regionManager.setCurrentRegion(request.body.regionId);
      return { success: true, ...result };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/regions/launch', { preHandler: [authMiddleware, requirePermission('regions', 'write')] }, async (request, reply) => {
    try {
      const region = await launcher.launchRegion(request.body);
      return { success: true, region };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Region routes registered');
}

