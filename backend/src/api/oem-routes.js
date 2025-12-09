/**
 * OEM API Routes
 * Phase 73: Hardware OEM Partnerships
 */

import { getOEMManager } from '../oem/OEMManager.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerOEMRoutes(fastify) {
  const oemManager = getOEMManager();
  oemManager.initialize().catch(err => console.error('Failed to initialize OEM manager:', err));
  
  fastify.post('/api/oem/partners', { preHandler: [authMiddleware, requirePermission('oem', 'write')] }, async (request, reply) => {
    try {
      const partner = await oemManager.registerPartner(request.body);
      return { success: true, partner };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/oem/partners', { preHandler: [authMiddleware, requirePermission('oem', 'read')] }, async (request, reply) => {
    try {
      const partners = await oemManager.listPartners();
      return { success: true, partners, count: partners.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/oem/devices/certify', { preHandler: [authMiddleware, requirePermission('oem', 'write')] }, async (request, reply) => {
    try {
      const device = await oemManager.certifyDevice(request.body);
      return { success: true, device };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/oem/devices', { preHandler: [authMiddleware, requirePermission('oem', 'read')] }, async (request, reply) => {
    try {
      const filters = { partnerId: request.query.partnerId, certified: request.query.certified === 'true' };
      const devices = await oemManager.listDevices(filters);
      return { success: true, devices, count: devices.length };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ OEM routes registered');
}

