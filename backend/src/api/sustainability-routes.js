/**
 * Sustainability API Routes
 * Phase 97: Sustainability & Green Computing
 */

import { getGreenComputing } from '../sustainability/GreenComputing.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerSustainabilityRoutes(fastify) {
  const greenComputing = getGreenComputing();
  greenComputing.initialize().catch(err => console.error('Failed to initialize green computing:', err));
  
  fastify.post('/api/sustainability/energy', { preHandler: [authMiddleware, requirePermission('sustainability', 'write')] }, async (request, reply) => {
    try {
      const result = await greenComputing.trackEnergy(request.body.consumption);
      return { success: true, ...result };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/sustainability/reduction', { preHandler: [authMiddleware, requirePermission('sustainability', 'read')] }, async (request, reply) => {
    try {
      const reduction = await greenComputing.getReduction();
      return { success: true, ...reduction };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Sustainability routes registered');
}

