/**
 * ML Platform API Routes
 * Phases 85-88: ML Platform
 */

import { getTrainingPipeline } from '../ml/TrainingPipeline.js';
import { getAutoML } from '../ml/AutoML.js';
import { getInferenceEngine } from '../ml/InferenceEngine.js';
import { getFederatedLearning } from '../ml/FederatedLearning.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerMLRoutes(fastify) {
  const training = getTrainingPipeline();
  const automl = getAutoML();
  const inference = getInferenceEngine();
  const federated = getFederatedLearning();
  
  training.initialize().catch(err => console.error('Failed to initialize training:', err));
  automl.initialize().catch(err => console.error('Failed to initialize AutoML:', err));
  inference.initialize().catch(err => console.error('Failed to initialize inference:', err));
  federated.initialize().catch(err => console.error('Failed to initialize federated learning:', err));
  
  // Training routes
  fastify.post('/api/ml/experiments', { preHandler: [authMiddleware, requirePermission('ml', 'write')] }, async (request, reply) => {
    try {
      const experiment = await training.createExperiment(request.body);
      return { success: true, experiment };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/ml/experiments', { preHandler: [authMiddleware, requirePermission('ml', 'read')] }, async (request, reply) => {
    try {
      const experiments = await training.listExperiments();
      return { success: true, experiments, count: experiments.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  // AutoML routes
  fastify.post('/api/ml/optimize', { preHandler: [authMiddleware, requirePermission('ml', 'write')] }, async (request, reply) => {
    try {
      const optimization = await automl.optimizeModel(request.body.modelId, request.body);
      return { success: true, optimization };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  // Inference routes
  fastify.post('/api/ml/serve', { preHandler: [authMiddleware, requirePermission('ml', 'write')] }, async (request, reply) => {
    try {
      const serving = await inference.serveModel(request.body.modelId, request.body.version, request.body);
      return { success: true, serving };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/ml/ab-test', { preHandler: [authMiddleware, requirePermission('ml', 'write')] }, async (request, reply) => {
    try {
      const test = await inference.createABTest(request.body);
      return { success: true, test };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  // Federated learning routes
  fastify.post('/api/ml/federated/nodes', { preHandler: [authMiddleware, requirePermission('ml', 'write')] }, async (request, reply) => {
    try {
      const node = await federated.registerNode(request.body.nodeId, request.body.metadata);
      return { success: true, node };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/ml/federated/rounds', { preHandler: [authMiddleware, requirePermission('ml', 'write')] }, async (request, reply) => {
    try {
      const round = await federated.startRound(request.body);
      return { success: true, round };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ ML routes registered');
}

