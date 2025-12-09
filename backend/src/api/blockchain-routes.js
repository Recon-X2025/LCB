/**
 * Blockchain Integration API Routes
 * Phase 93: Blockchain Integration
 */

import { getBlockchainIntegration } from '../blockchain/BlockchainIntegration.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerBlockchainRoutes(fastify) {
  const blockchain = getBlockchainIntegration();
  blockchain.initialize().catch(err => console.error('Failed to initialize blockchain:', err));
  
  fastify.post('/api/blockchain/contracts', { preHandler: [authMiddleware, requirePermission('blockchain', 'write')] }, async (request, reply) => {
    try {
      const contract = await blockchain.deployContract(request.body.protocol, request.body);
      return { success: true, contract };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/blockchain/protocols', { preHandler: [authMiddleware, requirePermission('blockchain', 'read')] }, async (request, reply) => {
    try {
      const protocols = await blockchain.getSupportedProtocols();
      return { success: true, protocols };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Blockchain routes registered');
}

