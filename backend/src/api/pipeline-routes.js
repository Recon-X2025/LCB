/**
 * Data Pipeline API Routes
 * Phase 89: Advanced Data Pipeline
 */

import { getDataPipeline } from '../pipelines/DataPipeline.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerPipelineRoutes(fastify) {
  const pipeline = getDataPipeline();
  pipeline.initialize().catch(err => console.error('Failed to initialize data pipeline:', err));
  
  fastify.post('/api/pipelines', { preHandler: [authMiddleware, requirePermission('pipelines', 'write')] }, async (request, reply) => {
    try {
      const created = await pipeline.createPipeline(request.body);
      return { success: true, pipeline: created };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/pipelines/:pipelineId/process', { preHandler: [authMiddleware, requirePermission('pipelines', 'write')] }, async (request, reply) => {
    try {
      const result = await pipeline.processData(request.params.pipelineId, request.body.data);
      return { success: true, ...result };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/pipelines/stats', { preHandler: [authMiddleware, requirePermission('pipelines', 'read')] }, async (request, reply) => {
    try {
      const processed = await pipeline.getDailyProcessed();
      return { success: true, dailyProcessed: processed };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Pipeline routes registered');
}

