/**
 * Secrets API Routes
 */

import { getSecretsService } from './SecretsService.js';
import { getRotationScheduler } from './RotationScheduler.js';
import { getKMSAdapter } from './KMSAdapter.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

/**
 * Register secrets routes
 * @param {object} fastify - Fastify instance
 */
export function registerSecretsRoutes(fastify) {
  const secretsService = getSecretsService();
  const rotationScheduler = getRotationScheduler();
  const kmsAdapter = getKMSAdapter();

  // Initialize services
  secretsService.initialize().catch(err => {
    console.error('Failed to initialize secrets service:', err);
  });
  
  rotationScheduler.initialize().then(() => {
    rotationScheduler.start(60000); // Check every minute
  }).catch(err => {
    console.error('Failed to initialize rotation scheduler:', err);
  });
  
  kmsAdapter.initialize().catch(err => {
    console.error('Failed to initialize KMS adapter:', err);
  });

  // Get all secrets (metadata only, no values)
  fastify.get('/api/secrets', {
    preHandler: [authMiddleware, requirePermission('secrets', 'get')]
  }, async (request, reply) => {
    try {
      const tenant = request.user.tenant || 'default';
      const userId = request.user.id || null;
      
      const secrets = await secretsService.listSecrets(tenant, userId);
      
      return {
        secrets,
        count: secrets.length,
        tenant
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get a specific secret (metadata only)
  fastify.get('/api/secrets/:key', {
    preHandler: [authMiddleware, requirePermission('secrets', 'get')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const tenant = request.user.tenant || 'default';
      const userId = request.user.id || null;
      
      const secret = await secretsService.getSecret(key, tenant, userId);
      
      // Return metadata only (no value)
      return {
        secret: {
          key: secret.key,
          version: secret.version,
          tenant: secret.tenant,
          description: secret.description,
          tags: secret.tags,
          createdAt: secret.createdAt,
          updatedAt: secret.updatedAt
        }
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get secret value (requires explicit request)
  fastify.get('/api/secrets/:key/value', {
    preHandler: [authMiddleware, requirePermission('secrets', 'get')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const tenant = request.user.tenant || 'default';
      const userId = request.user.id || null;
      
      const secret = await secretsService.getSecret(key, tenant, userId);
      
      return {
        key: secret.key,
        value: secret.value,
        version: secret.version,
        tenant: secret.tenant
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Create a secret
  fastify.post('/api/secrets', {
    preHandler: [authMiddleware, requirePermission('secrets', 'create')]
  }, async (request, reply) => {
    try {
      const { key, value, description, tags, rotationPolicy } = request.body;
      const tenant = request.user.tenant || 'default';
      const userId = request.user.id || null;
      
      if (!key || !value) {
        return reply.code(400).send({
          error: 'key and value are required'
        });
      }
      
      const secret = await secretsService.createSecret(key, value, {
        tenant,
        description,
        tags,
        rotationPolicy,
        userId
      });
      
      return {
        success: true,
        secret
      };
    } catch (err) {
      if (err.message.includes('already exists')) {
        return reply.code(409).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Update secret (creates new version)
  fastify.put('/api/secrets/:key', {
    preHandler: [authMiddleware, requirePermission('secrets', 'update')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const { value, description, tags, rotationPolicy } = request.body;
      const tenant = request.user.tenant || 'default';
      const userId = request.user.id || null;
      
      if (value) {
        // Update secret value (creates new version)
        const updated = await secretsService.updateSecret(key, value, {
          tenant,
          userId
        });
        return {
          success: true,
          secret: updated
        };
      } else {
        // Update metadata only (rotation policy)
        if (rotationPolicy !== undefined) {
          await secretsService.setRotationPolicy(key, rotationPolicy, tenant, userId);
        }
        // Note: description and tags updates would need separate endpoint
        return {
          success: true,
          message: 'Metadata updated'
        };
      }
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Delete a secret
  fastify.delete('/api/secrets/:key', {
    preHandler: [authMiddleware, requirePermission('secrets', 'delete')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const tenant = request.user.tenant || 'default';
      
      await controller.deleteSecret(key, tenant);
      
      return {
        success: true,
        message: `Secret ${key} deleted successfully`
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Rotate a secret (manual rotation)
  fastify.post('/api/secrets/:key/rotate', {
    preHandler: [authMiddleware, requirePermission('secrets', 'update')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const { value } = request.body;
      const tenant = request.user.tenant || 'default';
      const userId = request.user.id || null;
      
      if (!value) {
        return reply.code(400).send({
          error: 'value is required for rotation'
        });
      }
      
      const rotated = await rotationScheduler.rotateSecret(key, tenant, 'Manual rotation');
      
      return {
        success: true,
        secret: rotated
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get secret versions
  fastify.get('/api/secrets/:key/versions', {
    preHandler: [authMiddleware, requirePermission('secrets', 'get')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const tenant = request.user.tenant || 'default';
      
      const versions = await secretsService.getSecretVersions(key, tenant);
      
      return {
        success: true,
        versions
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Set rotation policy
  fastify.post('/api/secrets/:key/rotation-policy', {
    preHandler: [authMiddleware, requirePermission('secrets', 'update')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const { policy } = request.body;
      const tenant = request.user.tenant || 'default';
      const userId = request.user.id || null;
      
      const result = await secretsService.setRotationPolicy(key, policy, tenant, userId);
      
      return {
        success: true,
        result
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get rotation history
  fastify.get('/api/secrets/:key/rotation-history', {
    preHandler: [authMiddleware, requirePermission('secrets', 'get')]
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const tenant = request.user.tenant || 'default';
      
      // Get secret metadata to get ID
      const metadata = await secretsService.getStorageManager().get(`secrets:${tenant}:${key}`);
      if (!metadata) {
        return reply.code(404).send({
          error: `Secret ${key} not found`
        });
      }
      
      const history = rotationScheduler.getRotationHistory(metadata.id);
      
      return {
        success: true,
        history
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get KMS status
  fastify.get('/api/secrets/kms/status', {
    preHandler: [authMiddleware, requirePermission('secrets', 'get')]
  }, async (request, reply) => {
    try {
      const status = kmsAdapter.getStatus();
      
      return {
        success: true,
        status
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  console.log('✓ Secrets routes registered');
}

