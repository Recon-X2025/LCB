/**
 * Edge & IoT API Routes
 * Phases 82-83: Edge Computing & IoT
 */

import { getEdgeExpansion } from '../edge/EdgeExpansion.js';
import { getIoTPlatform } from '../iot/IoTPlatform.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerEdgeIoTRoutes(fastify) {
  const edgeExpansion = getEdgeExpansion();
  const iotPlatform = getIoTPlatform();
  
  edgeExpansion.initialize().catch(err => console.error('Failed to initialize edge expansion:', err));
  iotPlatform.initialize().catch(err => console.error('Failed to initialize IoT platform:', err));
  
  // Edge routes
  fastify.post('/api/edge/nodes', { preHandler: [authMiddleware, requirePermission('edge', 'write')] }, async (request, reply) => {
    try {
      const node = await edgeExpansion.registerNode(request.body);
      return { success: true, node };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/edge/nodes', { preHandler: [authMiddleware, requirePermission('edge', 'read')] }, async (request, reply) => {
    try {
      const nodes = await edgeExpansion.listNodes();
      const count = await edgeExpansion.getNodeCount();
      return { success: true, nodes, count };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  // IoT routes
  fastify.post('/api/iot/devices', { preHandler: [authMiddleware, requirePermission('iot', 'write')] }, async (request, reply) => {
    try {
      const device = await iotPlatform.registerDevice(request.body);
      return { success: true, device };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/iot/devices', { preHandler: [authMiddleware, requirePermission('iot', 'read')] }, async (request, reply) => {
    try {
      const devices = await iotPlatform.listDevices();
      const count = await iotPlatform.getDeviceCount();
      return { success: true, devices, count };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Edge & IoT routes registered');
}

