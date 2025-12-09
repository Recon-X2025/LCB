/**
 * License API Routes
 */

import { getLicenseManager } from './LicenseManager.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerLicenseRoutes(fastify) {
  const licenseManager = getLicenseManager();

  licenseManager.initialize().catch(err => {
    console.error('Failed to initialize license manager:', err);
  });

  // Get license info
  fastify.get('/api/license', {
    preHandler: [authMiddleware, requirePermission('license', 'read')]
  }, async (request, reply) => {
    try {
      const info = await licenseManager.getLicenseInfo();
      return { license: info };
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Activate license (offline)
  fastify.post('/api/license/activate/offline', {
    preHandler: [authMiddleware, requirePermission('license', 'activate')]
  }, async (request, reply) => {
    try {
      const { licenseFilePath } = request.body;
      if (!licenseFilePath) {
        return reply.code(400).send({ error: 'licenseFilePath is required' });
      }

      const result = await licenseManager.activateOffline(licenseFilePath);
      return { success: true, ...result };
    } catch (err) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // Activate license (online)
  fastify.post('/api/license/activate/online', {
    preHandler: [authMiddleware, requirePermission('license', 'activate')]
  }, async (request, reply) => {
    try {
      const { licenseKey } = request.body;
      if (!licenseKey) {
        return reply.code(400).send({ error: 'licenseKey is required' });
      }

      const machineId = licenseManager.getMachineId();
      const result = await licenseManager.activateOnline(licenseKey, machineId);
      return { success: true, ...result };
    } catch (err) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // Get machine ID
  fastify.get('/api/license/machine-id', {
    preHandler: [authMiddleware, requirePermission('license', 'read')]
  }, async (request, reply) => {
    try {
      const machineId = licenseManager.getMachineId();
      return { machineId };
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Check license validity
  fastify.get('/api/license/validate', {
    preHandler: [authMiddleware, requirePermission('license', 'read')]
  }, async (request, reply) => {
    try {
      const validation = await licenseManager.isValid();
      return validation;
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Check feature availability
  fastify.get('/api/license/feature/:feature', {
    preHandler: [authMiddleware, requirePermission('license', 'read')]
  }, async (request, reply) => {
    try {
      const { feature } = request.params;
      const hasFeature = await licenseManager.hasFeature(feature);
      return { feature, enabled: hasFeature };
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  console.log('✓ License routes registered');
}

