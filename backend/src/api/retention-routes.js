/**
 * Retention Policy API Routes
 */

import { getRetentionScheduler } from '../compliance/RetentionScheduler.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerRetentionRoutes(fastify) {
  const scheduler = getRetentionScheduler();
  
  scheduler.initialize().catch(err => {
    console.error('Failed to initialize retention scheduler:', err);
  });
  
  // Start scheduler
  scheduler.start().catch(err => {
    console.error('Failed to start retention scheduler:', err);
  });
  
  // Create retention policy
  fastify.post('/api/compliance/retention', {
    preHandler: [authMiddleware, requirePermission('compliance', 'write')]
  }, async (request, reply) => {
    try {
      const policy = await scheduler.createRetentionPolicy(request.body);
      
      return {
        success: true,
        policy
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get retention policy
  fastify.get('/api/compliance/retention/:policyId', {
    preHandler: [authMiddleware, requirePermission('compliance', 'read')]
  }, async (request, reply) => {
    try {
      const { policyId } = request.params;
      const policy = await scheduler.getRetentionPolicy(policyId);
      
      if (!policy) {
        return reply.code(404).send({
          success: false,
          error: `Retention policy ${policyId} not found`
        });
      }
      
      return {
        success: true,
        policy
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // List retention policies
  fastify.get('/api/compliance/retention', {
    preHandler: [authMiddleware, requirePermission('compliance', 'read')]
  }, async (request, reply) => {
    try {
      const filters = {
        resourceType: request.query.resourceType,
        enabled: request.query.enabled === 'true' ? true : 
                 request.query.enabled === 'false' ? false : undefined
      };
      
      const policies = await scheduler.listRetentionPolicies(filters);
      
      return {
        success: true,
        policies,
        count: policies.length
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Update retention policy
  fastify.put('/api/compliance/retention/:policyId', {
    preHandler: [authMiddleware, requirePermission('compliance', 'write')]
  }, async (request, reply) => {
    try {
      const { policyId } = request.params;
      const policy = await scheduler.updateRetentionPolicy(policyId, request.body);
      
      return {
        success: true,
        policy
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Delete retention policy
  fastify.delete('/api/compliance/retention/:policyId', {
    preHandler: [authMiddleware, requirePermission('compliance', 'delete')]
  }, async (request, reply) => {
    try {
      const { policyId } = request.params;
      const policy = await scheduler.deleteRetentionPolicy(policyId);
      
      return {
        success: true,
        policy
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Run retention policy manually
  fastify.post('/api/compliance/retention/:policyId/run', {
    preHandler: [authMiddleware, requirePermission('compliance', 'write')]
  }, async (request, reply) => {
    try {
      const { policyId } = request.params;
      const { dryRun = false } = request.body;
      
      const result = await scheduler.runPolicy(policyId, dryRun);
      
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
  
  console.log('✓ Retention routes registered');
}

