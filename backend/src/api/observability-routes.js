/**
 * Observability API Routes
 * Phase 67: Advanced Logging & Observability
 */

import { getObservabilityManager } from '../observability/ObservabilityManager.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerObservabilityRoutes(fastify) {
  const observabilityManager = getObservabilityManager();
  
  observabilityManager.initialize().catch(err => {
    console.error('Failed to initialize observability manager:', err);
  });
  
  // Get trace
  fastify.get('/api/observability/traces/:traceId', {
    preHandler: [authMiddleware, requirePermission('observability', 'read')]
  }, async (request, reply) => {
    try {
      const { traceId } = request.params;
      const trace = observabilityManager.getTrace(traceId);
      
      if (!trace) {
        return reply.code(404).send({
          success: false,
          error: `Trace ${traceId} not found`
        });
      }
      
      return {
        success: true,
        trace
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Search traces
  fastify.get('/api/observability/traces', {
    preHandler: [authMiddleware, requirePermission('observability', 'read')]
  }, async (request, reply) => {
    try {
      const filters = {
        operation: request.query.operation,
        status: request.query.status,
        startTime: request.query.startTime ? parseInt(request.query.startTime) : undefined,
        endTime: request.query.endTime ? parseInt(request.query.endTime) : undefined
      };
      
      const traces = observabilityManager.searchTraces(filters);
      
      return {
        success: true,
        traces,
        count: traces.length
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Search logs
  fastify.get('/api/observability/logs', {
    preHandler: [authMiddleware, requirePermission('observability', 'read')]
  }, async (request, reply) => {
    try {
      const filters = {
        level: request.query.level,
        message: request.query.message,
        startTime: request.query.startTime,
        endTime: request.query.endTime
      };
      
      const logs = observabilityManager.searchLogs(filters);
      
      return {
        success: true,
        logs,
        count: logs.length
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get summary
  fastify.get('/api/observability/summary', {
    preHandler: [authMiddleware, requirePermission('observability', 'read')]
  }, async (request, reply) => {
    try {
      const summary = observabilityManager.getSummary();
      
      return {
        success: true,
        ...summary
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  console.log('✓ Observability routes registered');
}

