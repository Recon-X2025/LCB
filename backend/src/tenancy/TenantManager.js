/**
 * Tenant Manager
 * Advanced tenant management with isolation, quotas, and billing
 * Phase 61: Multi-Tenancy Enhancement
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { EventEmitter } from 'events';

/**
 * Tenant Manager
 * Manages tenants with advanced isolation, quotas, and billing
 */
export class TenantManager extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.tenants = new Map(); // tenantId -> tenant config
    this.quotas = new Map(); // tenantId -> quota usage
    this.isolationPolicies = new Map(); // tenantId -> isolation policy
  }
  
  /**
   * Initialize tenant manager
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    // Load tenants from storage
    await this.loadTenants();
    
    // Initialize quota tracking
    await this.initializeQuotaTracking();
    
    console.log('✓ Tenant manager initialized');
  }
  
  /**
   * Load tenants from storage
   */
  async loadTenants() {
    try {
      const tenantKeys = await this.storageManager.list('tenant:');
      for (const key of tenantKeys) {
        const tenant = await this.storageManager.get(key);
        if (tenant) {
          this.tenants.set(tenant.id, tenant);
        }
      }
    } catch (err) {
      console.warn('Failed to load tenants:', err.message);
    }
  }
  
  /**
   * Initialize quota tracking
   */
  async initializeQuotaTracking() {
    try {
      const quotaKeys = await this.storageManager.list('tenant-quota:');
      for (const key of quotaKeys) {
        const quota = await this.storageManager.get(key);
        if (quota) {
          this.quotas.set(quota.tenantId, quota);
        }
      }
    } catch (err) {
      console.warn('Failed to load quotas:', err.message);
    }
  }
  
  /**
   * Create or update tenant
   */
  async createTenant(tenantSpec) {
    const {
      id,
      name,
      description = '',
      enabled = true,
      isolationLevel = 'standard', // standard, enhanced, strict
      quotas = {},
      billingPlan = 'free', // free, pro, team, enterprise
      metadata = {}
    } = tenantSpec;
    
    if (!id || !name) {
      throw new Error('Tenant ID and name are required');
    }
    
    const tenant = {
      id,
      name,
      description,
      enabled,
      isolationLevel,
      quotas: {
        storage: quotas.storage || 1024 * 1024 * 1024, // 1GB default
        compute: quotas.compute || 1000, // 1000 compute units/month
        functions: quotas.functions || 10, // 10 functions max
        apiRequests: quotas.apiRequests || 10000, // 10K requests/month
        bandwidth: quotas.bandwidth || 10 * 1024 * 1024 * 1024, // 10GB/month
        ...quotas
      },
      billingPlan,
      metadata,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    // Initialize quota usage
    if (!this.quotas.has(id)) {
      await this.initializeTenantQuota(id);
    }
    
    // Set isolation policy based on level
    await this.setIsolationPolicy(id, isolationLevel);
    
    this.tenants.set(id, tenant);
    await this.storageManager.put(`tenant:${id}`, tenant);
    
    this.emit('tenant:created', tenant);
    
    return tenant;
  }
  
  /**
   * Get tenant
   */
  async getTenant(tenantId) {
    return this.tenants.get(tenantId) || null;
  }
  
  /**
   * List tenants
   */
  async listTenants(filters = {}) {
    let tenants = Array.from(this.tenants.values());
    
    if (filters.enabled !== undefined) {
      tenants = tenants.filter(t => t.enabled === filters.enabled);
    }
    
    if (filters.billingPlan) {
      tenants = tenants.filter(t => t.billingPlan === filters.billingPlan);
    }
    
    return tenants;
  }
  
  /**
   * Update tenant
   */
  async updateTenant(tenantId, updates) {
    const tenant = this.tenants.get(tenantId);
    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    
    Object.assign(tenant, updates, {
      updatedAt: new Date().toISOString()
    });
    
    if (updates.isolationLevel) {
      await this.setIsolationPolicy(tenantId, updates.isolationLevel);
    }
    
    this.tenants.set(tenantId, tenant);
    await this.storageManager.put(`tenant:${tenantId}`, tenant);
    
    this.emit('tenant:updated', tenant);
    
    return tenant;
  }
  
  /**
   * Delete tenant
   */
  async deleteTenant(tenantId) {
    const tenant = this.tenants.get(tenantId);
    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    
    this.tenants.delete(tenantId);
    this.quotas.delete(tenantId);
    this.isolationPolicies.delete(tenantId);
    
    await this.storageManager.delete(`tenant:${tenantId}`);
    await this.storageManager.delete(`tenant-quota:${tenantId}`);
    await this.storageManager.delete(`tenant-isolation:${tenantId}`);
    
    this.emit('tenant:deleted', tenant);
    
    return tenant;
  }
  
  /**
   * Initialize tenant quota usage
   */
  async initializeTenantQuota(tenantId) {
    const quota = {
      tenantId,
      usage: {
        storage: 0,
        compute: 0,
        functions: 0,
        apiRequests: 0,
        bandwidth: 0
      },
      resetAt: this.getNextResetDate(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    this.quotas.set(tenantId, quota);
    await this.storageManager.put(`tenant-quota:${tenantId}`, quota);
    
    return quota;
  }
  
  /**
   * Get quota usage
   */
  async getQuotaUsage(tenantId) {
    const quota = this.quotas.get(tenantId);
    if (!quota) {
      return await this.initializeTenantQuota(tenantId);
    }
    
    // Check if quota needs reset
    if (new Date(quota.resetAt) < new Date()) {
      await this.resetQuota(tenantId);
      return this.quotas.get(tenantId);
    }
    
    return quota;
  }
  
  /**
   * Reset quota
   */
  async resetQuota(tenantId) {
    const quota = this.quotas.get(tenantId);
    if (!quota) {
      return await this.initializeTenantQuota(tenantId);
    }
    
    quota.usage = {
      storage: 0,
      compute: 0,
      functions: 0,
      apiRequests: 0,
      bandwidth: 0
    };
    quota.resetAt = this.getNextResetDate();
    quota.updatedAt = new Date().toISOString();
    
    this.quotas.set(tenantId, quota);
    await this.storageManager.put(`tenant-quota:${tenantId}`, quota);
    
    this.emit('quota:reset', { tenantId, quota });
    
    return quota;
  }
  
  /**
   * Check quota
   */
  async checkQuota(tenantId, resourceType, amount = 1) {
    const tenant = await this.getTenant(tenantId);
    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    
    if (!tenant.enabled) {
      throw new Error(`Tenant ${tenantId} is disabled`);
    }
    
    const quota = await this.getQuotaUsage(tenantId);
    const limit = tenant.quotas[resourceType];
    const usage = quota.usage[resourceType] || 0;
    
    if (usage + amount > limit) {
      return {
        allowed: false,
        limit,
        usage,
        remaining: Math.max(0, limit - usage),
        requested: amount
      };
    }
    
    return {
      allowed: true,
      limit,
      usage,
      remaining: limit - usage,
      requested: amount
    };
  }
  
  /**
   * Consume quota
   */
  async consumeQuota(tenantId, resourceType, amount = 1) {
    const check = await this.checkQuota(tenantId, resourceType, amount);
    
    if (!check.allowed) {
      throw new Error(`Quota exceeded for ${resourceType}: ${check.usage + amount} > ${check.limit}`);
    }
    
    const quota = this.quotas.get(tenantId);
    quota.usage[resourceType] = (quota.usage[resourceType] || 0) + amount;
    quota.updatedAt = new Date().toISOString();
    
    this.quotas.set(tenantId, quota);
    await this.storageManager.put(`tenant-quota:${tenantId}`, quota);
    
    this.emit('quota:consumed', { tenantId, resourceType, amount, quota });
    
    return quota;
  }
  
  /**
   * Set isolation policy
   */
  async setIsolationPolicy(tenantId, level) {
    const policies = {
      standard: {
        networkIsolation: false,
        resourceIsolation: true,
        dataIsolation: true,
        crossTenantAccess: false
      },
      enhanced: {
        networkIsolation: true,
        resourceIsolation: true,
        dataIsolation: true,
        crossTenantAccess: false,
        encryption: true
      },
      strict: {
        networkIsolation: true,
        resourceIsolation: true,
        dataIsolation: true,
        crossTenantAccess: false,
        encryption: true,
        auditLogging: true,
        complianceMode: true
      }
    };
    
    const policy = policies[level] || policies.standard;
    
    this.isolationPolicies.set(tenantId, {
      tenantId,
      level,
      ...policy,
      updatedAt: new Date().toISOString()
    });
    
    await this.storageManager.put(`tenant-isolation:${tenantId}`, {
      tenantId,
      level,
      ...policy,
      updatedAt: new Date().toISOString()
    });
    
    return policy;
  }
  
  /**
   * Get isolation policy
   */
  async getIsolationPolicy(tenantId) {
    return this.isolationPolicies.get(tenantId) || null;
  }
  
  /**
   * Check if tenant can access resource
   */
  async canAccessResource(tenantId, resourceTenantId) {
    if (tenantId === resourceTenantId) {
      return true;
    }
    
    const policy = await this.getIsolationPolicy(tenantId);
    if (!policy || policy.crossTenantAccess) {
      return false;
    }
    
    return false;
  }
  
  /**
   * Get next reset date (first of next month)
   */
  getNextResetDate() {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return nextMonth.toISOString();
  }
  
  /**
   * Get tenant statistics
   */
  async getTenantStatistics(tenantId) {
    const tenant = await this.getTenant(tenantId);
    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    
    const quota = await this.getQuotaUsage(tenantId);
    const policy = await this.getIsolationPolicy(tenantId);
    
    return {
      tenant,
      quota,
      policy,
      usage: {
        storage: {
          used: quota.usage.storage,
          limit: tenant.quotas.storage,
          percentage: (quota.usage.storage / tenant.quotas.storage * 100).toFixed(2)
        },
        compute: {
          used: quota.usage.compute,
          limit: tenant.quotas.compute,
          percentage: (quota.usage.compute / tenant.quotas.compute * 100).toFixed(2)
        },
        functions: {
          used: quota.usage.functions,
          limit: tenant.quotas.functions,
          percentage: (quota.usage.functions / tenant.quotas.functions * 100).toFixed(2)
        },
        apiRequests: {
          used: quota.usage.apiRequests,
          limit: tenant.quotas.apiRequests,
          percentage: (quota.usage.apiRequests / tenant.quotas.apiRequests * 100).toFixed(2)
        }
      }
    };
  }
}

// Singleton instance
let tenantManagerInstance = null;

export function getTenantManager() {
  if (!tenantManagerInstance) {
    tenantManagerInstance = new TenantManager();
  }
  return tenantManagerInstance;
}

