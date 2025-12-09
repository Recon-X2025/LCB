/**
 * Security AI API Routes
 * Phase 96: Advanced Security AI
 */

import { getSecurityAI } from '../security/SecurityAI.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerSecurityAIRoutes(fastify) {
  const securityAI = getSecurityAI();
  securityAI.initialize().catch(err => console.error('Failed to initialize security AI:', err));
  
  fastify.post('/api/security/ai/detect', { preHandler: [authMiddleware, requirePermission('security', 'write')] }, async (request, reply) => {
    try {
      const threat = await securityAI.detectThreat(request.body);
      return { success: true, threat };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/security/ai/threats/:threatId/confirm', { preHandler: [authMiddleware, requirePermission('security', 'write')] }, async (request, reply) => {
    try {
      const threat = await securityAI.confirmThreat(request.params.threatId, request.body.confirmed);
      return { success: true, threat };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/security/ai/accuracy', { preHandler: [authMiddleware, requirePermission('security', 'read')] }, async (request, reply) => {
    try {
      const accuracy = await securityAI.getAccuracy();
      return { success: true, accuracy };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Security AI routes registered');
}

