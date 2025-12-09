/**
 * Rate Limit Middleware
 * Phase 66: API Rate Limiting & Throttling
 */

import { getRateLimiter } from './RateLimiter.js';

/**
 * Rate limit middleware
 */
export async function rateLimitMiddleware(request, reply) {
  const tenantId = request.user?.tenant || 'default';
  const endpoint = request.routerPath || request.url;
  
  try {
    const rateLimiter = getRateLimiter();
    await rateLimiter.initialize();
    
    const tenantConfig = await rateLimiter.getTenantRateLimit(tenantId);
    const check = await rateLimiter.checkRateLimit(tenantId, endpoint, tenantConfig);
    
    if (!check.allowed) {
      return reply.code(429).send({
        error: 'Rate limit exceeded',
        limit: check.limit,
        remaining: check.remaining,
        retryAfter: check.retryAfter,
        resetAt: check.resetAt
      });
    }
    
    // Add rate limit headers
    reply.header('X-RateLimit-Limit', check.limit);
    reply.header('X-RateLimit-Remaining', check.remaining);
    reply.header('X-RateLimit-Reset', check.resetAt.getTime());
    
    if (check.burstUsed !== undefined) {
      reply.header('X-RateLimit-Burst-Used', check.burstUsed);
      reply.header('X-RateLimit-Burst-Remaining', check.burstRemaining);
    }
    
    return;
  } catch (err) {
    // If rate limiting fails, allow request but log error
    console.error('Rate limit check failed:', err.message);
    return;
  }
}

