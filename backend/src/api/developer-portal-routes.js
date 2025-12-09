/**
 * Developer Portal API Routes
 * Phase 75: API Gateway & Developer Portal
 */

import { getDeveloperPortal } from './developer-portal.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerDeveloperPortalRoutes(fastify) {
  const portal = getDeveloperPortal();
  portal.initialize().catch(err => console.error('Failed to initialize developer portal:', err));
  
  fastify.post('/api/developer/endpoints', { preHandler: [authMiddleware, requirePermission('developer', 'write')] }, async (request, reply) => {
    try {
      const endpoint = await portal.registerEndpoint(request.body);
      return { success: true, endpoint };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/developer/endpoints', { preHandler: [authMiddleware, requirePermission('developer', 'read')] }, async (request, reply) => {
    try {
      const filters = { version: request.query.version };
      const endpoints = await portal.listEndpoints(filters);
      return { success: true, endpoints, count: endpoints.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Developer portal routes registered');
}

