/**
 * GA Launch API Routes
 * Phase 76: General Availability (GA) Launch
 */

import { getGALaunch } from '../ga/GALaunch.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerGARoutes(fastify) {
  const gaLaunch = getGALaunch();
  gaLaunch.initialize().catch(err => console.error('Failed to initialize GA launch:', err));
  
  fastify.get('/api/ga/status', { preHandler: [authMiddleware, requirePermission('ga', 'read')] }, async (request, reply) => {
    try {
      const status = await gaLaunch.getLaunchStatus();
      return { success: true, ...status };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/ga/deployments', { preHandler: [authMiddleware, requirePermission('ga', 'write')] }, async (request, reply) => {
    try {
      const { count } = request.body;
      const status = await gaLaunch.updateDeploymentCount(count);
      return { success: true, ...status };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ GA routes registered');
}

