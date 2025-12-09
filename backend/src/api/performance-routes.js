/**
 * Performance Monitoring API Routes
 * Phase 63: Performance Monitoring & Optimization
 */

import { getPerformanceMonitor } from '../monitoring/PerformanceMonitor.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

export function registerPerformanceRoutes(fastify) {
  const performanceMonitor = getPerformanceMonitor();
  
  performanceMonitor.initialize().catch(err => {
    console.error('Failed to initialize performance monitor:', err);
  });
  
  // Get performance metrics
  fastify.get('/api/performance/metrics', {
    preHandler: [authMiddleware, requirePermission('monitoring', 'read')]
  }, async (request, reply) => {
    try {
      const metrics = performanceMonitor.getMetrics();
      
      return {
        success: true,
        metrics
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get performance report
  fastify.get('/api/performance/report', {
    preHandler: [authMiddleware, requirePermission('monitoring', 'read')]
  }, async (request, reply) => {
    try {
      const report = await performanceMonitor.getPerformanceReport();
      
      return {
        success: true,
        ...report
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get bottlenecks
  fastify.get('/api/performance/bottlenecks', {
    preHandler: [authMiddleware, requirePermission('monitoring', 'read')]
  }, async (request, reply) => {
    try {
      const analysis = await performanceMonitor.analyzePerformance();
      
      return {
        success: true,
        bottlenecks: analysis.bottlenecks,
        recommendations: analysis.recommendations
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  console.log('✓ Performance routes registered');
}

