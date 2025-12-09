/**
 * Quantum-Safe Crypto API Routes
 * Phase 92: Quantum-Safe Cryptography
 */

import { getQuantumSafeCrypto } from '../crypto/QuantumSafeCrypto.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerQuantumCryptoRoutes(fastify) {
  const quantumCrypto = getQuantumSafeCrypto();
  quantumCrypto.initialize().catch(err => console.error('Failed to initialize quantum crypto:', err));
  
  fastify.post('/api/crypto/quantum/hybrid/enable', { preHandler: [authMiddleware, requirePermission('crypto', 'write')] }, async (request, reply) => {
    try {
      const result = await quantumCrypto.enableHybridEncryption();
      return { success: true, ...result };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/crypto/quantum/migrate', { preHandler: [authMiddleware, requirePermission('crypto', 'write')] }, async (request, reply) => {
    try {
      const migration = await quantumCrypto.migrateKeys(request.body.keyId, request.body.algorithm);
      return { success: true, migration };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/crypto/quantum/algorithms', { preHandler: [authMiddleware, requirePermission('crypto', 'read')] }, async (request, reply) => {
    try {
      const algorithms = await quantumCrypto.getSupportedAlgorithms();
      return { success: true, algorithms };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Quantum crypto routes registered');
}

