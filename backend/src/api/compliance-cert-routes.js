/**
 * Compliance Certifications API Routes
 * Phase 70: Advanced Compliance & Certifications
 */

import { getComplianceCertifications } from '../compliance/ComplianceCertifications.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerComplianceCertRoutes(fastify) {
  const certs = getComplianceCertifications();
  certs.initialize().catch(err => console.error('Failed to initialize compliance certs:', err));
  
  fastify.post('/api/compliance/certifications', { preHandler: [authMiddleware, requirePermission('compliance', 'write')] }, async (request, reply) => {
    try {
      const cert = await certs.createCertification(request.body);
      return { success: true, certification: cert };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/compliance/certifications', { preHandler: [authMiddleware, requirePermission('compliance', 'read')] }, async (request, reply) => {
    try {
      const filters = { type: request.query.type, status: request.query.status };
      const certifications = await certs.listCertifications(filters);
      return { success: true, certifications, count: certifications.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/compliance/certifications/:certId', { preHandler: [authMiddleware, requirePermission('compliance', 'read')] }, async (request, reply) => {
    try {
      const cert = await certs.getCertification(request.params.certId);
      if (!cert) return reply.code(404).send({ success: false, error: 'Certification not found' });
      return { success: true, certification: cert };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Compliance certification routes registered');
}

