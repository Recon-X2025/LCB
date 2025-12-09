/**
 * Inference API Routes
 * Provides API endpoints for model inference with rate limiting
 */

import { getInferenceRunner } from '../compute/inferenceRunner.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';

// Simple in-memory rate limiter
class RateLimiter {
  constructor() {
    this.requests = new Map(); // key -> { count, resetTime }
  }
  
  check(key, limit, windowMs) {
    const now = Date.now();
    const record = this.requests.get(key);
    
    if (!record || now > record.resetTime) {
      // New window
      this.requests.set(key, {
        count: 1,
        resetTime: now + windowMs
      });
      return true;
    }
    
    if (record.count >= limit) {
      return false;
    }
    
    record.count++;
    return true;
  }
  
  getRemaining(key, limit) {
    const record = this.requests.get(key);
    if (!record) return limit;
    return Math.max(0, limit - record.count);
  }
  
  getResetTime(key) {
    const record = this.requests.get(key);
    return record ? record.resetTime : null;
  }
}

const rateLimiter = new RateLimiter();

/**
 * Register inference routes
 */
export async function registerInferenceRoutes(fastify) {
  const inferenceRunner = getInferenceRunner();
  await inferenceRunner.initialize();
  
  // Run inference
  fastify.post('/api/inference/run', {
    preHandler: [
      authMiddleware,
      requirePermission('inference', 'execute'),
      async (request, reply) => {
        // Rate limiting
        const tenant = request.user?.tenant || 'default';
        const clientId = request.user?.id || request.ip || 'anonymous';
        const rateLimitKey = `${tenant}-${clientId}`;
        
        // Strict rate limits: 10 requests per minute per client
        const limit = 10;
        const windowMs = 60000; // 1 minute
        
        if (!rateLimiter.check(rateLimitKey, limit, windowMs)) {
          const remaining = rateLimiter.getRemaining(rateLimitKey, limit);
          const resetTime = rateLimiter.getResetTime(rateLimitKey);
          
          reply.code(429);
          reply.header('X-RateLimit-Limit', limit);
          reply.header('X-RateLimit-Remaining', remaining);
          reply.header('X-RateLimit-Reset', new Date(resetTime).toISOString());
          
          return {
            success: false,
            error: 'RESOURCE_LIMIT_EXCEEDED: Rate limit exceeded. Maximum 10 requests per minute.',
            rateLimit: {
              limit,
              remaining,
              resetTime: new Date(resetTime).toISOString()
            }
          };
        }
        
        // Add rate limit headers
        const remaining = rateLimiter.getRemaining(rateLimitKey, limit);
        const resetTime = rateLimiter.getResetTime(rateLimitKey);
        reply.header('X-RateLimit-Limit', limit);
        reply.header('X-RateLimit-Remaining', remaining);
        reply.header('X-RateLimit-Reset', new Date(resetTime).toISOString());
      }
    ]
  }, async (request, reply) => {
    try {
      const { modelId, input, options = {} } = request.body;
      
      if (!modelId) {
        return reply.code(400).send({
          success: false,
          error: 'modelId is required'
        });
      }
      
      if (!input) {
        return reply.code(400).send({
          success: false,
          error: 'input is required'
        });
      }
      
      // Get tenant and user from request
      const tenant = request.user?.tenant || 'default';
      const userId = request.user?.id || 'anonymous';
      
      // Merge options with tenant and userId
      const inferenceOptions = {
        ...options,
        tenant,
        userId
      };
      
      // Run inference
      const result = await inferenceRunner.runInference(modelId, input, inferenceOptions);
      
      return {
        success: true,
        ...result
      };
    } catch (err) {
      // Check for policy violation errors
      if (err.message.includes('POLICY_VIOLATION')) {
        reply.code(403);
        return {
          success: false,
          error: err.message,
          type: 'POLICY_VIOLATION'
        };
      }
      
      // Check for resource limit errors
      if (err.message.includes('RESOURCE_LIMIT_EXCEEDED')) {
        reply.code(429);
        return {
          success: false,
          error: err.message,
          type: 'RESOURCE_LIMIT_EXCEEDED'
        };
      }
      
      reply.code(500);
      return {
        success: false,
        error: err.message
      };
    }
  });
  
  // Get inference status
  fastify.get('/api/inference/status', {
    preHandler: [authMiddleware, requirePermission('inference', 'get')]
  }, async (request, reply) => {
    try {
      const runner = getInferenceRunner();
      
      return {
        success: true,
        status: {
          activeExecutions: runner.activeExecutions.size,
          maxConcurrent: runner.maxConcurrent,
          backends: Array.from(runner.backends.keys())
        }
      };
    } catch (err) {
      reply.code(500);
      return {
        success: false,
        error: err.message
      };
    }
  });
  
  // Get model audit logs
  fastify.get('/api/inference/audit', {
    preHandler: [authMiddleware, requirePermission('inference', 'get')]
  }, async (request, reply) => {
    try {
      const { getModelAuditLogger } = await import('../audit/ModelAuditLogger.js');
      const auditLogger = getModelAuditLogger();
      await auditLogger.initialize();
      
      const {
        modelId,
        tenant,
        userId,
        startDate,
        endDate,
        success,
        limit = 100,
        offset = 0
      } = request.query;
      
      // Get tenant from user if not specified
      const userTenant = request.user?.tenant || 'default';
      const searchTenant = tenant || userTenant;
      
      const results = await auditLogger.searchLogs({
        modelId,
        tenant: searchTenant,
        userId,
        startDate,
        endDate,
        success: success !== undefined ? success === 'true' : undefined,
        limit: parseInt(limit),
        offset: parseInt(offset)
      });
      
      return {
        success: true,
        ...results
      };
    } catch (err) {
      reply.code(500);
      return {
        success: false,
        error: err.message
      };
    }
  });
  
  // Get model audit statistics
  fastify.get('/api/inference/audit/stats', {
    preHandler: [authMiddleware, requirePermission('inference', 'get')]
  }, async (request, reply) => {
    try {
      const { getModelAuditLogger } = await import('../audit/ModelAuditLogger.js');
      const auditLogger = getModelAuditLogger();
      await auditLogger.initialize();
      
      const {
        modelId,
        tenant,
        startDate,
        endDate
      } = request.query;
      
      // Get tenant from user if not specified
      const userTenant = request.user?.tenant || 'default';
      const searchTenant = tenant || userTenant;
      
      const stats = await auditLogger.getStatistics({
        modelId,
        tenant: searchTenant,
        startDate,
        endDate
      });
      
      return {
        success: true,
        statistics: stats
      };
    } catch (err) {
      reply.code(500);
      return {
        success: false,
        error: err.message
      };
    }
  });
}

