/**
 * SSO API Routes
 * Phase 69: Enterprise SSO & Identity Management
 */

import { getSSOManager } from '../auth/sso/SSOManager.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerSSORoutes(fastify) {
  const ssoManager = getSSOManager();
  ssoManager.initialize().catch(err => console.error('Failed to initialize SSO manager:', err));
  
  fastify.post('/api/sso/saml/register', { preHandler: [authMiddleware, requirePermission('sso', 'write')] }, async (request, reply) => {
    try {
      const provider = await ssoManager.registerSAMLProvider(request.body);
      return { success: true, provider };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/sso/oidc/register', { preHandler: [authMiddleware, requirePermission('sso', 'write')] }, async (request, reply) => {
    try {
      const provider = await ssoManager.registerOIDCProvider(request.body);
      return { success: true, provider };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/sso/providers', { preHandler: [authMiddleware, requirePermission('sso', 'read')] }, async (request, reply) => {
    try {
      const providers = await ssoManager.listProviders({ type: request.query.type });
      return { success: true, providers, count: providers.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ SSO routes registered');
}

