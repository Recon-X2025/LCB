/**
 * Notebook API Routes
 * Optional notebook runtime endpoints
 */

import { getNotebookService } from '../notebook/NotebookService.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerNotebookRoutes(fastify) {
  const notebookService = getNotebookService();
  
  notebookService.initialize().catch(err => {
    console.error('Failed to initialize notebook service:', err);
  });
  
  // Get notebook status
  fastify.get('/api/notebook/status', {
    preHandler: [authMiddleware, requirePermission('notebook', 'read')]
  }, async (request, reply) => {
    try {
      const status = await notebookService.getStatus();
      
      return {
        success: true,
        ...status
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Enable notebook
  fastify.post('/api/notebook/enable', {
    preHandler: [authMiddleware, requirePermission('notebook', 'write')]
  }, async (request, reply) => {
    try {
      const result = await notebookService.enable();
      
      return {
        success: true,
        enabled: true,
        ...result
      };
    } catch (err) {
      console.error('Error enabling notebook:', err);
      return reply.code(400).send({
        success: false,
        error: err.message || 'Failed to enable notebook service'
      });
    }
  });
  
  // Disable notebook
  fastify.post('/api/notebook/disable', {
    preHandler: [authMiddleware, requirePermission('notebook', 'write')]
  }, async (request, reply) => {
    try {
      const result = await notebookService.disable();
      
      return {
        success: true,
        ...result
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get configuration
  fastify.get('/api/notebook/config', {
    preHandler: [authMiddleware, requirePermission('notebook', 'read')]
  }, async (request, reply) => {
    try {
      const config = await notebookService.getConfig();
      
      return {
        success: true,
        config
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Update configuration
  fastify.put('/api/notebook/config', {
    preHandler: [authMiddleware, requirePermission('notebook', 'write')]
  }, async (request, reply) => {
    try {
      const result = await notebookService.updateConfig(request.body);
      
      return {
        success: true,
        ...result
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // List notebooks (only if enabled)
  fastify.get('/api/notebook/notebooks', {
    preHandler: [authMiddleware, requirePermission('notebook', 'read')]
  }, async (request, reply) => {
    try {
      if (!notebookService.isEnabled()) {
        return reply.code(403).send({
          success: false,
          error: 'Notebook service is disabled'
        });
      }
      
      const notebooks = await notebookService.listNotebooks();
      
      return {
        success: true,
        notebooks
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  console.log('✓ Notebook routes registered');
}

