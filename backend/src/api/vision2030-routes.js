/**
 * Vision 2030 Platform API Routes
 * Phase 100: Vision 2030 Platform
 */

import { getVision2030Platform } from '../platform/Vision2030.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerVision2030Routes(fastify) {
  const platform = getVision2030Platform();
  platform.initialize().catch(err => console.error('Failed to initialize Vision 2030:', err));
  
  fastify.get('/api/platform/vision2030', { preHandler: [authMiddleware, requirePermission('platform', 'read')] }, async (request, reply) => {
    try {
      const status = await platform.getPlatformStatus();
      return { success: true, ...status };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/platform/vision2030/deployments', { preHandler: [authMiddleware, requirePermission('platform', 'write')] }, async (request, reply) => {
    try {
      const result = await platform.updateDeployments(request.body.count);
      return { success: true, ...result };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Vision 2030 routes registered');
}

