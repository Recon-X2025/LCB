/**
 * AI Assistants API Routes
 * Phase 94: Advanced AI Assistants
 */

import { getAIAssistants } from '../ai/AIAssistants.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerAIAssistantRoutes(fastify) {
  const aiAssistants = getAIAssistants();
  aiAssistants.initialize().catch(err => console.error('Failed to initialize AI assistants:', err));
  
  fastify.post('/api/ai/assistants', { preHandler: [authMiddleware, requirePermission('ai', 'write')] }, async (request, reply) => {
    try {
      const assistant = await aiAssistants.createAssistant(request.body);
      return { success: true, assistant };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/ai/assistants/:assistantId/operate', { preHandler: [authMiddleware, requirePermission('ai', 'write')] }, async (request, reply) => {
    try {
      const result = await aiAssistants.performOperation(request.params.assistantId, request.body.operation);
      return { success: true, ...result };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/ai/automation-rate', { preHandler: [authMiddleware, requirePermission('ai', 'read')] }, async (request, reply) => {
    try {
      const rate = await aiAssistants.getAutomationRate();
      return { success: true, automationRate: rate };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ AI assistant routes registered');
}

