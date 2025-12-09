/**
 * Partner Integration API Routes
 * Phase 84: Partner Integration Hub
 */

import { getPartnerHub } from '../integrations/PartnerHub.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerIntegrationRoutes(fastify) {
  const partnerHub = getPartnerHub();
  partnerHub.initialize().catch(err => console.error('Failed to initialize partner hub:', err));
  
  fastify.post('/api/integrations', { preHandler: [authMiddleware, requirePermission('integrations', 'write')] }, async (request, reply) => {
    try {
      const integration = await partnerHub.registerIntegration(request.body);
      return { success: true, integration };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/integrations', { preHandler: [authMiddleware, requirePermission('integrations', 'read')] }, async (request, reply) => {
    try {
      const integrations = await partnerHub.listIntegrations();
      return { success: true, integrations, count: integrations.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/integrations/webhooks', { preHandler: [authMiddleware, requirePermission('integrations', 'write')] }, async (request, reply) => {
    try {
      const webhook = await partnerHub.createWebhook(request.body);
      return { success: true, webhook };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Integration routes registered');
}

