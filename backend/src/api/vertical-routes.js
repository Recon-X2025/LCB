/**
 * Vertical Solutions API Routes
 * Phases 77-79: Vertical Solutions
 */

import { getHealthcareVertical } from '../verticals/HealthcareVertical.js';
import { getFinancialVertical } from '../verticals/FinancialVertical.js';
import { getGovernmentVertical } from '../verticals/GovernmentVertical.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerVerticalRoutes(fastify) {
  const healthcare = getHealthcareVertical();
  const financial = getFinancialVertical();
  const government = getGovernmentVertical();
  
  healthcare.initialize().catch(err => console.error('Failed to initialize healthcare:', err));
  financial.initialize().catch(err => console.error('Failed to initialize financial:', err));
  government.initialize().catch(err => console.error('Failed to initialize government:', err));
  
  // Healthcare routes
  fastify.post('/api/verticals/healthcare/deployments', { preHandler: [authMiddleware, requirePermission('verticals', 'write')] }, async (request, reply) => {
    try {
      const deployment = await healthcare.createDeployment(request.body);
      return { success: true, deployment };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/verticals/healthcare/templates', { preHandler: [authMiddleware, requirePermission('verticals', 'read')] }, async (request, reply) => {
    try {
      const templates = await healthcare.listTemplates();
      return { success: true, templates, count: templates.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  // Financial routes
  fastify.post('/api/verticals/financial/deployments', { preHandler: [authMiddleware, requirePermission('verticals', 'write')] }, async (request, reply) => {
    try {
      const deployment = await financial.createDeployment(request.body);
      return { success: true, deployment };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  // Government routes
  fastify.post('/api/verticals/government/deployments', { preHandler: [authMiddleware, requirePermission('verticals', 'write')] }, async (request, reply) => {
    try {
      const deployment = await government.createDeployment(request.body);
      return { success: true, deployment };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Vertical routes registered');
}

