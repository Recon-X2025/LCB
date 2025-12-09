/**
 * Collaboration Tools API Routes
 * Phase 99: Advanced Collaboration Tools
 */

import { getCollaborationTools } from '../collaboration/CollaborationTools.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerCollaborationRoutes(fastify) {
  const collaboration = getCollaborationTools();
  collaboration.initialize().catch(err => console.error('Failed to initialize collaboration:', err));
  
  fastify.post('/api/collaboration/workspaces', { preHandler: [authMiddleware, requirePermission('collaboration', 'write')] }, async (request, reply) => {
    try {
      const workspace = await collaboration.createWorkspace(request.body);
      return { success: true, workspace };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.post('/api/collaboration/workspaces/:workspaceId/join', { preHandler: [authMiddleware, requirePermission('collaboration', 'write')] }, async (request, reply) => {
    try {
      const workspace = await collaboration.joinWorkspace(request.params.workspaceId, request.user.id);
      return { success: true, workspace };
    } catch (err) {
      return reply.code(400).send({ success: false, error: err.message });
    }
  });
  
  fastify.get('/api/collaboration/active-users', { preHandler: [authMiddleware, requirePermission('collaboration', 'read')] }, async (request, reply) => {
    try {
      const count = await collaboration.getActiveUserCount();
      return { success: true, activeUsers: count };
    } catch (err) {
      return reply.code(500).send({ success: false, error: err.message });
    }
  });
  
  console.log('✓ Collaboration routes registered');
}

