/**
 * Advanced Reporting API Routes
 * Phase 74: Advanced Analytics & Reporting
 */

import { getAdvancedReporting } from '../analytics/AdvancedReporting.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerReportingRoutes(fastify) {
  const reporting = getAdvancedReporting();
  reporting.initialize().catch(err => console.error('Failed to initialize reporting:', err));
  
  fastify.get('/api/reporting/templates', { preHandler: [authMiddleware, requirePermission('reporting', 'read')] }, async (request, reply) => {
    try {
      const templates = await reporting.listTemplates();
      return { success: true, templates, count: templates.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/reporting/reports', { preHandler: [authMiddleware, requirePermission('reporting', 'write')] }, async (request, reply) => {
    try {
      const report = await reporting.createReport(request.body);
      return { success: true, report };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/reporting/reports', { preHandler: [authMiddleware, requirePermission('reporting', 'read')] }, async (request, reply) => {
    try {
      const reports = await reporting.listReports();
      return { success: true, reports, count: reports.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Reporting routes registered');
}

