/**
 * Backup API Routes
 * Phase 65: Data Backup & Disaster Recovery
 */

import { getBackupManager } from '../backup/BackupManager.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerBackupRoutes(fastify) {
  const backupManager = getBackupManager();
  
  backupManager.initialize().catch(err => {
    console.error('Failed to initialize backup manager:', err);
  });
  
  // Create backup
  fastify.post('/api/backup', {
    preHandler: [authMiddleware, requirePermission('backup', 'write')]
  }, async (request, reply) => {
    try {
      const backup = await backupManager.createBackup(request.body);
      
      return {
        success: true,
        backup
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // List backups
  fastify.get('/api/backup', {
    preHandler: [authMiddleware, requirePermission('backup', 'read')]
  }, async (request, reply) => {
    try {
      const filters = {
        status: request.query.status,
        type: request.query.type
      };
      
      const backups = await backupManager.listBackups(filters);
      
      return {
        success: true,
        backups,
        count: backups.length
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Restore backup
  fastify.post('/api/backup/:backupId/restore', {
    preHandler: [authMiddleware, requirePermission('backup', 'write')]
  }, async (request, reply) => {
    try {
      const { backupId } = request.params;
      const result = await backupManager.restoreBackup(backupId, request.body);
      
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
  
  // Get RPO/RTO
  fastify.get('/api/backup/rpo-rto', {
    preHandler: [authMiddleware, requirePermission('backup', 'read')]
  }, async (request, reply) => {
    try {
      const rpo = await backupManager.getRPO();
      const rto = await backupManager.getRTO();
      
      return {
        success: true,
        rpo,
        rto
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Enable replication
  fastify.post('/api/backup/replication/enable', {
    preHandler: [authMiddleware, requirePermission('backup', 'write')]
  }, async (request, reply) => {
    try {
      const { regions } = request.body;
      const result = await backupManager.enableReplication(regions);
      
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
  
  console.log('✓ Backup routes registered');
}

