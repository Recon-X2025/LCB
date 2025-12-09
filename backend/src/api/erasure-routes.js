/**
 * Erasure API Routes
 * Data erasure endpoints for privacy compliance
 */

import { getErasureService } from '../compliance/ErasureService.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerErasureRoutes(fastify) {
  const erasureService = getErasureService();
  
  erasureService.initialize().catch(err => {
    console.error('Failed to initialize erasure service:', err);
  });
  
  // Erase by pattern
  fastify.post('/api/compliance/erase/pattern', {
    preHandler: [authMiddleware, requirePermission('compliance', 'erase')]
  }, async (request, reply) => {
    try {
      const { pattern, dryRun = false, resourceType = null } = request.body;
      
      if (!pattern) {
        return reply.code(400).send({
          success: false,
          error: 'Pattern is required'
        });
      }
      
      const result = await erasureService.eraseByPattern(pattern, {
        dryRun,
        resourceType,
        confirm: !dryRun,
        userId: request.user.id
      });
      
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
  
  // Erase by user ID
  fastify.post('/api/compliance/erase/user/:userId', {
    preHandler: [authMiddleware, requirePermission('compliance', 'erase')]
  }, async (request, reply) => {
    try {
      const { userId } = request.params;
      const { dryRun = false } = request.body;
      
      const result = await erasureService.eraseByUserId(userId, {
        dryRun,
        confirm: !dryRun,
        requestingUserId: request.user.id
      });
      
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
  
  // Erase by tenant
  fastify.post('/api/compliance/erase/tenant/:tenant', {
    preHandler: [authMiddleware, requirePermission('compliance', 'erase')]
  }, async (request, reply) => {
    try {
      const { tenant } = request.params;
      const { dryRun = false } = request.body;
      
      const result = await erasureService.eraseByTenant(tenant, {
        dryRun,
        confirm: !dryRun,
        userId: request.user.id
      });
      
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
  
  // Erase by resource type
  fastify.post('/api/compliance/erase/resource/:resourceType', {
    preHandler: [authMiddleware, requirePermission('compliance', 'erase')]
  }, async (request, reply) => {
    try {
      const { resourceType } = request.params;
      const { dryRun = false, age = null } = request.body;
      
      const result = await erasureService.eraseByResourceType(resourceType, {
        dryRun,
        age,
        confirm: !dryRun,
        userId: request.user.id
      });
      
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
  
  // Verify erasure
  fastify.get('/api/compliance/erase/verify', {
    preHandler: [authMiddleware, requirePermission('compliance', 'read')]
  }, async (request, reply) => {
    try {
      const { pattern } = request.query;
      
      if (!pattern) {
        return reply.code(400).send({
          success: false,
          error: 'Pattern is required'
        });
      }
      
      const result = await erasureService.verifyErasure(pattern);
      
      return {
        success: true,
        ...result
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  console.log('✓ Erasure routes registered');
}

