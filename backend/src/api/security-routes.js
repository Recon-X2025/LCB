/**
 * Security Hardening API Routes
 * Phase 64: Advanced Security Hardening
 */

import { getSecurityHardening } from '../security/SecurityHardening.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerSecurityRoutes(fastify) {
  const securityHardening = getSecurityHardening();
  
  securityHardening.initialize().catch(err => {
    console.error('Failed to initialize security hardening:', err);
  });
  
  // Get security status
  fastify.get('/api/security/status', {
    preHandler: [authMiddleware, requirePermission('security', 'read')]
  }, async (request, reply) => {
    try {
      const status = await securityHardening.getSecurityStatus();
      
      return {
        success: true,
        ...status
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Enable zero-trust
  fastify.post('/api/security/zero-trust/enable', {
    preHandler: [authMiddleware, requirePermission('security', 'write')]
  }, async (request, reply) => {
    try {
      const result = await securityHardening.enableZeroTrust();
      
      return {
        success: true,
        ...result
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Enable mTLS
  fastify.post('/api/security/mtls/enable', {
    preHandler: [authMiddleware, requirePermission('security', 'write')]
  }, async (request, reply) => {
    try {
      const result = await securityHardening.enableMTLS();
      
      return {
        success: true,
        ...result
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Generate certificate
  fastify.post('/api/security/certificates', {
    preHandler: [authMiddleware, requirePermission('security', 'write')]
  }, async (request, reply) => {
    try {
      const { clientId } = request.body;
      const certificate = await securityHardening.generateClientCertificate(clientId);
      
      return {
        success: true,
        certificate
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Perform security audit
  fastify.post('/api/security/audit', {
    preHandler: [authMiddleware, requirePermission('security', 'read')]
  }, async (request, reply) => {
    try {
      const audit = await securityHardening.performSecurityAudit();
      
      return {
        success: true,
        audit
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  console.log('✓ Security routes registered');
}

