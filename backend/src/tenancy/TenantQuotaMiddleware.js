/**
 * Tenant Quota Middleware
 * Enforces resource quotas per tenant
 */

import { getTenantManager } from './TenantManager.js';

/**
 * Middleware to check quota before processing request
 */
export async function tenantQuotaMiddleware(request, reply) {
  const tenantId = request.user?.tenant || 'default';
  const resourceType = request.routeOptions?.quotaResource || 'apiRequests';
  
  try {
    const tenantManager = getTenantManager();
    await tenantManager.initialize();
    
    const check = await tenantManager.checkQuota(tenantId, resourceType, 1);
    
    if (!check.allowed) {
      return reply.code(429).send({
        error: 'Quota exceeded',
        resourceType,
        limit: check.limit,
        usage: check.usage,
        remaining: check.remaining,
        resetAt: (await tenantManager.getQuotaUsage(tenantId)).resetAt
      });
    }
    
    // Consume quota after successful request
    request.on('response', async () => {
      if (reply.statusCode < 400) {
        try {
          await tenantManager.consumeQuota(tenantId, resourceType, 1);
        } catch (err) {
          console.warn('Failed to consume quota:', err.message);
        }
      }
    });
    
    return;
  } catch (err) {
    // If quota system fails, allow request but log error
    console.error('Quota check failed:', err.message);
    return;
  }
}

/**
 * Check quota for specific resource
 */
export async function checkResourceQuota(tenantId, resourceType, amount) {
  const tenantManager = getTenantManager();
  await tenantManager.initialize();
  
  return await tenantManager.checkQuota(tenantId, resourceType, amount);
}

/**
 * Consume quota for specific resource
 */
export async function consumeResourceQuota(tenantId, resourceType, amount) {
  const tenantManager = getTenantManager();
  await tenantManager.initialize();
  
  return await tenantManager.consumeQuota(tenantId, resourceType, amount);
}

