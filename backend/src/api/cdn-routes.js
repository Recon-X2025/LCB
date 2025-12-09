/**
 * Global CDN API Routes
 * Phase 98: Global Content Delivery Network
 */

import { getGlobalCDN } from '../cdn/GlobalCDN.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerCDNRoutes(fastify) {
  const cdn = getGlobalCDN();
  cdn.initialize().catch(err => console.error('Failed to initialize CDN:', err));
  
  fastify.post('/api/cdn/nodes', { preHandler: [authMiddleware, requirePermission('cdn', 'write')] }, async (request, reply) => {
    try {
      const node = await cdn.registerEdgeNode(request.body);
      return { success: true, node };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/cdn/cache', { preHandler: [authMiddleware, requirePermission('cdn', 'write')] }, async (request, reply) => {
    try {
      const result = await cdn.cacheContent(request.body.contentId, request.body.content, request.body.ttl);
      return { success: true, ...result };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/cdn/content/:contentId', { preHandler: [authMiddleware, requirePermission('cdn', 'read')] }, async (request, reply) => {
    try {
      const result = await cdn.getContent(request.params.contentId);
      return { success: true, ...result };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/cdn/latency', { preHandler: [authMiddleware, requirePermission('cdn', 'read')] }, async (request, reply) => {
    try {
      const latency = await cdn.getAverageLatency();
      return { success: true, averageLatency: latency };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ CDN routes registered');
}

