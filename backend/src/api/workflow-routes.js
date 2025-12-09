/**
 * Workflow Automation API Routes
 * Phase 91: Advanced Workflow Automation
 */

import { getWorkflowBuilder } from '../workflows/WorkflowBuilder.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerWorkflowRoutes(fastify) {
  const workflowBuilder = getWorkflowBuilder();
  workflowBuilder.initialize().catch(err => console.error('Failed to initialize workflow builder:', err));
  
  fastify.get('/api/workflows/templates', { preHandler: [authMiddleware, requirePermission('workflows', 'read')] }, async (request, reply) => {
    try {
      const templates = await workflowBuilder.listTemplates();
      return { success: true, templates, count: templates.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/workflows', { preHandler: [authMiddleware, requirePermission('workflows', 'write')] }, async (request, reply) => {
    try {
      const workflow = await workflowBuilder.createWorkflow(request.body);
      return { success: true, workflow };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Workflow routes registered');
}

