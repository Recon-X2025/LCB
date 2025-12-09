/**
 * Federated Job Scheduler API Routes
 */

import { getFederatedJobScheduler } from '../jobs/FederatedJobScheduler.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerJobRoutes(fastify) {
  const scheduler = getFederatedJobScheduler();
  
  scheduler.initialize().catch(err => {
    console.error('Failed to initialize job scheduler:', err);
  });
  
  // Start scheduler
  scheduler.start().catch(err => {
    console.error('Failed to start job scheduler:', err);
  });
  
  // Create job
  fastify.post('/api/jobs', {
    preHandler: [authMiddleware, requirePermission('jobs', 'create')]
  }, async (request, reply) => {
    try {
      const job = await scheduler.createJob(request.body);
      return {
        success: true,
        job
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get job
  fastify.get('/api/jobs/:jobId', {
    preHandler: [authMiddleware, requirePermission('jobs', 'read')]
  }, async (request, reply) => {
    try {
      const { jobId } = request.params;
      const job = await scheduler.getJob(jobId);
      
      if (!job) {
        return reply.code(404).send({
          success: false,
          error: `Job ${jobId} not found`
        });
      }
      
      return {
        success: true,
        job
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // List jobs
  fastify.get('/api/jobs', {
    preHandler: [authMiddleware, requirePermission('jobs', 'read')]
  }, async (request, reply) => {
    try {
      const filters = {
        status: request.query.status,
        type: request.query.type,
        nodeId: request.query.nodeId
      };
      
      const jobs = await scheduler.listJobs(filters);
      
      return {
        success: true,
        jobs,
        count: jobs.length
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Update job
  fastify.put('/api/jobs/:jobId', {
    preHandler: [authMiddleware, requirePermission('jobs', 'update')]
  }, async (request, reply) => {
    try {
      const { jobId } = request.params;
      const job = await scheduler.updateJob(jobId, request.body);
      
      return {
        success: true,
        job
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Delete job
  fastify.delete('/api/jobs/:jobId', {
    preHandler: [authMiddleware, requirePermission('jobs', 'delete')]
  }, async (request, reply) => {
    try {
      const { jobId } = request.params;
      const job = await scheduler.deleteJob(jobId);
      
      return {
        success: true,
        job
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get job history
  fastify.get('/api/jobs/:jobId/history', {
    preHandler: [authMiddleware, requirePermission('jobs', 'read')]
  }, async (request, reply) => {
    try {
      const { jobId } = request.params;
      const history = await scheduler.getJobHistory(jobId);
      
      return {
        success: true,
        history
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Retry job
  fastify.post('/api/jobs/:jobId/retry', {
    preHandler: [authMiddleware, requirePermission('jobs', 'update')]
  }, async (request, reply) => {
    try {
      const { jobId } = request.params;
      const job = await scheduler.retryJob(jobId);
      
      return {
        success: true,
        job
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get available nodes
  fastify.get('/api/jobs/nodes', {
    preHandler: [authMiddleware, requirePermission('jobs', 'read')]
  }, async (request, reply) => {
    try {
      const nodes = await scheduler.getAvailableNodes();
      
      return {
        success: true,
        nodes
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  console.log('✓ Federated job routes registered');
}

