/**
 * Beta Program API Routes
 * Phase 68: Beta Program Launch
 */

import { getBetaProgram } from '../beta/BetaProgram.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerBetaRoutes(fastify) {
  const betaProgram = getBetaProgram();
  
  betaProgram.initialize().catch(err => {
    console.error('Failed to initialize beta program:', err);
  });
  
  // Register beta user
  fastify.post('/api/beta/register', {
    preHandler: [authMiddleware]
  }, async (request, reply) => {
    try {
      const user = await betaProgram.registerBetaUser(request.body);
      
      return {
        success: true,
        user
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Submit feedback
  fastify.post('/api/beta/feedback', {
    preHandler: [authMiddleware]
  }, async (request, reply) => {
    try {
      const feedback = await betaProgram.submitFeedback({
        ...request.body,
        userId: request.user.id
      });
      
      return {
        success: true,
        feedback
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Create support ticket
  fastify.post('/api/beta/support', {
    preHandler: [authMiddleware]
  }, async (request, reply) => {
    try {
      const ticket = await betaProgram.createSupportTicket({
        ...request.body,
        userId: request.user.id
      });
      
      return {
        success: true,
        ticket
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get statistics
  fastify.get('/api/beta/statistics', {
    preHandler: [authMiddleware, requirePermission('beta', 'read')]
  }, async (request, reply) => {
    try {
      const statistics = await betaProgram.getStatistics();
      
      return {
        success: true,
        ...statistics
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // List beta users
  fastify.get('/api/beta/users', {
    preHandler: [authMiddleware, requirePermission('beta', 'read')]
  }, async (request, reply) => {
    try {
      const filters = {
        status: request.query.status
      };
      
      const users = await betaProgram.listBetaUsers(filters);
      
      return {
        success: true,
        users,
        count: users.length
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // List feedback
  fastify.get('/api/beta/feedback', {
    preHandler: [authMiddleware, requirePermission('beta', 'read')]
  }, async (request, reply) => {
    try {
      const filters = {
        category: request.query.category,
        status: request.query.status,
        userId: request.query.userId
      };
      
      const feedback = await betaProgram.listFeedback(filters);
      
      return {
        success: true,
        feedback,
        count: feedback.length
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  console.log('✓ Beta routes registered');
}

