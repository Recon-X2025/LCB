/**
 * Feature Store API Routes
 */

import { getFeatureStore } from '../features/FeatureStore.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerFeatureRoutes(fastify) {
  const featureStore = getFeatureStore();
  
  featureStore.initialize().catch(err => {
    console.error('Failed to initialize feature store:', err);
  });
  
  // Create or update feature
  fastify.put('/api/features/:key', {
    preHandler: [authMiddleware, requirePermission('features', 'write')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const { value, metadata = {} } = request.body;
      
      if (value === undefined) {
        return reply.code(400).send({
          success: false,
          error: 'Value is required'
        });
      }
      
      const feature = await featureStore.putFeature(key, value, metadata);
      
      return {
        success: true,
        feature
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get feature
  fastify.get('/api/features/:key', {
    preHandler: [authMiddleware, requirePermission('features', 'read')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const includeHistory = request.query.history === 'true';
      
      const feature = await featureStore.getFeature(key, includeHistory);
      
      if (!feature) {
        return reply.code(404).send({
          success: false,
          error: `Feature ${key} not found`
        });
      }
      
      return {
        success: true,
        feature
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get feature by version
  fastify.get('/api/features/:key/version/:version', {
    preHandler: [authMiddleware, requirePermission('features', 'read')]
  }, async (request, reply) => {
    try {
      const { key, version } = request.params;
      const versionNum = parseInt(version);
      
      if (isNaN(versionNum)) {
        return reply.code(400).send({
          success: false,
          error: 'Invalid version number'
        });
      }
      
      const versionData = await featureStore.getFeatureVersion(key, versionNum);
      
      return {
        success: true,
        version: versionData
      };
    } catch (err) {
      return reply.code(404).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get feature history
  fastify.get('/api/features/:key/history', {
    preHandler: [authMiddleware, requirePermission('features', 'read')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const limit = parseInt(request.query.limit) || 10;
      
      const history = await featureStore.getFeatureHistory(key, limit);
      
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
  
  // List features
  fastify.get('/api/features', {
    preHandler: [authMiddleware, requirePermission('features', 'read')]
  }, async (request, reply) => {
    try {
      const prefix = request.query.prefix || '';
      const filters = {};
      
      if (request.query.metadata) {
        try {
          filters.metadata = JSON.parse(request.query.metadata);
        } catch {
          return reply.code(400).send({
            success: false,
            error: 'Invalid metadata filter format'
          });
        }
      }
      
      const features = await featureStore.listFeatures(prefix, filters);
      
      return {
        success: true,
        features,
        count: features.length
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Delete feature
  fastify.delete('/api/features/:key', {
    preHandler: [authMiddleware, requirePermission('features', 'delete')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      await featureStore.deleteFeature(key);
      
      return {
        success: true,
        message: `Feature ${key} deleted`
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Batch put features
  fastify.post('/api/features/batch', {
    preHandler: [authMiddleware, requirePermission('features', 'write')]
  }, async (request, reply) => {
    try {
      const { features } = request.body;
      
      if (!Array.isArray(features)) {
        return reply.code(400).send({
          success: false,
          error: 'Features must be an array'
        });
      }
      
      const results = await featureStore.batchPutFeatures(features);
      
      return {
        success: true,
        features: results,
        count: results.length
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Batch get features
  fastify.post('/api/features/batch/get', {
    preHandler: [authMiddleware, requirePermission('features', 'read')]
  }, async (request, reply) => {
    try {
      const { keys } = request.body;
      
      if (!Array.isArray(keys)) {
        return reply.code(400).send({
          success: false,
          error: 'Keys must be an array'
        });
      }
      
      const features = await featureStore.batchGetFeatures(keys);
      
      return {
        success: true,
        features,
        count: features.length
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Verify feature
  fastify.get('/api/features/:key/verify', {
    preHandler: [authMiddleware, requirePermission('features', 'read')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const verification = await featureStore.verifyFeature(key);
      
      return {
        success: true,
        ...verification
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get statistics
  fastify.get('/api/features/stats', {
    preHandler: [authMiddleware, requirePermission('features', 'read')]
  }, async (request, reply) => {
    try {
      const stats = await featureStore.getStatistics();
      
      return {
        success: true,
        statistics: stats
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  console.log('✓ Feature store routes registered');
}

