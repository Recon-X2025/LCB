/**
 * High Availability API Routes
 * Phase 62: High Availability & Failover
 */

import { getHAManager } from '../ha/HighAvailabilityManager.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerHARoutes(fastify) {
  const haManager = getHAManager();
  
  haManager.initialize().catch(err => {
    console.error('Failed to initialize HA manager:', err);
  });
  
  // Get HA status
  fastify.get('/api/ha/status', {
    preHandler: [authMiddleware, requirePermission('ha', 'read')]
  }, async (request, reply) => {
    try {
      const status = await haManager.getStatus();
      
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
  
  // Activate node
  fastify.post('/api/ha/activate', {
    preHandler: [authMiddleware, requirePermission('ha', 'write')]
  }, async (request, reply) => {
    try {
      const result = await haManager.activate();
      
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
  
  // Deactivate node
  fastify.post('/api/ha/deactivate', {
    preHandler: [authMiddleware, requirePermission('ha', 'write')]
  }, async (request, reply) => {
    try {
      const result = await haManager.deactivate();
      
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
  
  // Trigger failover
  fastify.post('/api/ha/failover', {
    preHandler: [authMiddleware, requirePermission('ha', 'write')]
  }, async (request, reply) => {
    try {
      await haManager.triggerFailover();
      
      return {
        success: true,
        message: 'Failover triggered'
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Attempt recovery
  fastify.post('/api/ha/recover', {
    preHandler: [authMiddleware, requirePermission('ha', 'write')]
  }, async (request, reply) => {
    try {
      const result = await haManager.attemptRecovery();
      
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
  
  // Enable replication
  fastify.post('/api/ha/replication/enable', {
    preHandler: [authMiddleware, requirePermission('ha', 'write')]
  }, async (request, reply) => {
    try {
      const result = await haManager.enableReplication();
      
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
  
  // Disable replication
  fastify.post('/api/ha/replication/disable', {
    preHandler: [authMiddleware, requirePermission('ha', 'write')]
  }, async (request, reply) => {
    try {
      const result = await haManager.disableReplication();
      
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
  
  console.log('✓ HA routes registered');
}

