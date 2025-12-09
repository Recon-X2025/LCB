/**
 * Rate Limiter
 * Phase 66: API Rate Limiting & Throttling
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { getTenantManager } from '../tenancy/TenantManager.js';

/**
 * Rate Limiter
 * Per-tenant rate limits, burst handling, quota management
 */
export class RateLimiter {
  constructor() {
    this.storageManager = null;
    this.tenantManager = null;
    this.rateLimits = new Map(); // tenantId -> rate limit config
    this.counters = new Map(); // key -> { count, resetAt }
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    this.tenantManager = getTenantManager();
    await this.tenantManager.initialize();
    
    console.log('✓ Rate Limiter initialized');
  }
  
  /**
   * Check rate limit
   */
  async checkRateLimit(tenantId, endpoint, options = {}) {
    const {
      limit = 100, // requests per window
      window = 60, // seconds
      burst = 10 // burst allowance
    } = options;
    
    const key = `${tenantId}:${endpoint}`;
    const now = Date.now();
    
    // Get or create counter
    let counter = this.counters.get(key);
    if (!counter || now >= counter.resetAt) {
      counter = {
        count: 0,
        resetAt: now + (window * 1000),
        burstUsed: 0
      };
      this.counters.set(key, counter);
    }
    
    // Check burst first
    if (counter.burstUsed < burst && counter.count >= limit) {
      counter.burstUsed++;
      return {
        allowed: true,
        limit,
        remaining: limit - counter.count,
        resetAt: new Date(counter.resetAt),
        burstUsed: counter.burstUsed,
        burstRemaining: burst - counter.burstUsed
      };
    }
    
    // Check regular limit
    if (counter.count >= limit) {
      return {
        allowed: false,
        limit,
        remaining: 0,
        resetAt: new Date(counter.resetAt),
        retryAfter: Math.ceil((counter.resetAt - now) / 1000)
      };
    }
    
    // Increment counter
    counter.count++;
    
    return {
      allowed: true,
      limit,
      remaining: limit - counter.count,
      resetAt: new Date(counter.resetAt),
      burstUsed: counter.burstUsed,
      burstRemaining: burst - counter.burstUsed
    };
  }
  
  /**
   * Get tenant rate limit config
   */
  async getTenantRateLimit(tenantId) {
    const tenant = await this.tenantManager.getTenant(tenantId);
    if (!tenant) {
      return {
        limit: 100,
        window: 60,
        burst: 10
      };
    }
    
    // Get from tenant config or use defaults
    const config = this.rateLimits.get(tenantId) || {
      limit: tenant.billingPlan === 'enterprise' ? 10000 : 
             tenant.billingPlan === 'team' ? 1000 : 100,
      window: 60,
      burst: tenant.billingPlan === 'enterprise' ? 100 : 
             tenant.billingPlan === 'team' ? 20 : 10
    };
    
    return config;
  }
  
  /**
   * Set tenant rate limit
   */
  async setTenantRateLimit(tenantId, config) {
    this.rateLimits.set(tenantId, config);
    await this.storageManager.put(`rate-limit:${tenantId}`, config);
    
    return config;
  }
  
  /**
   * Reset rate limit for tenant
   */
  async resetRateLimit(tenantId, endpoint) {
    const key = `${tenantId}:${endpoint}`;
    this.counters.delete(key);
    
    return { success: true };
  }
}

// Singleton instance
let rateLimiterInstance = null;

export function getRateLimiter() {
  if (!rateLimiterInstance) {
    rateLimiterInstance = new RateLimiter();
  }
  return rateLimiterInstance;
}

