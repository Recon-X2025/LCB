/**
 * Immersive Visualization API Routes
 * Phase 95: Immersive Visualization
 */

import { getImmersiveViz } from '../visualization/ImmersiveViz.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerVisualizationRoutes(fastify) {
  const immersiveViz = getImmersiveViz();
  immersiveViz.initialize().catch(err => console.error('Failed to initialize immersive viz:', err));
  
  fastify.post('/api/visualization/dashboards', { preHandler: [authMiddleware, requirePermission('visualization', 'write')] }, async (request, reply) => {
    try {
      const dashboard = await immersiveViz.createDashboard(request.body);
      return { success: true, dashboard };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/visualization/devices', { preHandler: [authMiddleware, requirePermission('visualization', 'read')] }, async (request, reply) => {
    try {
      const devices = await immersiveViz.getSupportedDevices();
      return { success: true, devices };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Visualization routes registered');
}

