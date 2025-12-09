/**
 * Tenant Billing
 * Billing per tenant with usage tracking
 */

import { getTenantManager } from './TenantManager.js';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { EventEmitter } from 'events';

/**
 * Billing plans
 */
export const BILLING_PLANS = {
  free: {
    name: 'Free',
    price: 0,
    limits: {
      storage: 1024 * 1024 * 1024, // 1GB
      compute: 1000,
      functions: 10,
      apiRequests: 10000,
      bandwidth: 10 * 1024 * 1024 * 1024 // 10GB
    }
  },
  pro: {
    name: 'Pro',
    price: 9, // $9/month
    limits: {
      storage: 5 * 1024 * 1024 * 1024, // 5GB
      compute: 10000,
      functions: 50,
      apiRequests: 100000,
      bandwidth: 100 * 1024 * 1024 * 1024 // 100GB
    }
  },
  team: {
    name: 'Team',
    price: 49, // $49/month per seat
    limits: {
      storage: 50 * 1024 * 1024 * 1024, // 50GB
      compute: 100000,
      functions: 200,
      apiRequests: 1000000,
      bandwidth: 1024 * 1024 * 1024 * 1024 // 1TB
    }
  },
  enterprise: {
    name: 'Enterprise',
    price: 0, // Custom pricing
    limits: {
      storage: Infinity,
      compute: Infinity,
      functions: Infinity,
      apiRequests: Infinity,
      bandwidth: Infinity
    }
  }
};

/**
 * Tenant Billing
 * Tracks usage and billing per tenant
 */
export class TenantBilling extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.tenantManager = null;
    this.billingRecords = new Map(); // tenantId -> billing records
  }
  
  /**
   * Initialize billing system
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    this.tenantManager = getTenantManager();
    await this.tenantManager.initialize();
    
    console.log('✓ Tenant billing initialized');
  }
  
  /**
   * Get billing plan for tenant
   */
  async getBillingPlan(tenantId) {
    const tenant = await this.tenantManager.getTenant(tenantId);
    if (!tenant) {
      return BILLING_PLANS.free;
    }
    
    return BILLING_PLANS[tenant.billingPlan] || BILLING_PLANS.free;
  }
  
  /**
   * Calculate usage cost
   */
  async calculateUsageCost(tenantId, period = 'monthly') {
    const tenant = await this.tenantManager.getTenant(tenantId);
    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    
    const quota = await this.tenantManager.getQuotaUsage(tenantId);
    const plan = await this.getBillingPlan(tenantId);
    
    // Base plan cost
    let cost = plan.price;
    
    // Overage costs (if applicable)
    const overages = {
      storage: Math.max(0, quota.usage.storage - tenant.quotas.storage),
      compute: Math.max(0, quota.usage.compute - tenant.quotas.compute),
      apiRequests: Math.max(0, quota.usage.apiRequests - tenant.quotas.apiRequests),
      bandwidth: Math.max(0, quota.usage.bandwidth - tenant.quotas.bandwidth)
    };
    
    // Calculate overage costs (example pricing)
    const overageCosts = {
      storage: (overages.storage / (1024 * 1024 * 1024)) * 0.10, // $0.10/GB
      compute: (overages.compute / 1000) * 0.01, // $0.01 per 1000 units
      apiRequests: (overages.apiRequests / 1000) * 0.001, // $0.001 per 1000 requests
      bandwidth: (overages.bandwidth / (1024 * 1024 * 1024)) * 0.05 // $0.05/GB
    };
    
    const totalOverage = Object.values(overageCosts).reduce((sum, cost) => sum + cost, 0);
    
    return {
      tenantId,
      plan: plan.name,
      baseCost: cost,
      overages,
      overageCosts,
      totalOverage,
      totalCost: cost + totalOverage,
      period,
      usage: quota.usage,
      limits: tenant.quotas
    };
  }
  
  /**
   * Record billing event
   */
  async recordBillingEvent(tenantId, event) {
    const {
      type, // usage, payment, refund, etc.
      amount,
      description,
      metadata = {}
    } = event;
    
    const record = {
      tenantId,
      type,
      amount,
      description,
      metadata,
      timestamp: new Date().toISOString()
    };
    
    const records = this.billingRecords.get(tenantId) || [];
    records.push(record);
    
    // Keep only last 1000 records
    if (records.length > 1000) {
      records.shift();
    }
    
    this.billingRecords.set(tenantId, records);
    await this.storageManager.put(`tenant-billing:${tenantId}:${Date.now()}`, record);
    
    this.emit('billing:event', record);
    
    return record;
  }
  
  /**
   * Get billing history
   */
  async getBillingHistory(tenantId, limit = 100) {
    const records = this.billingRecords.get(tenantId) || [];
    
    // Also load from storage
    try {
      const keys = await this.storageManager.list(`tenant-billing:${tenantId}:`);
      const storedRecords = await Promise.all(
        keys.slice(-limit).map(key => this.storageManager.get(key))
      );
      
      // Merge and sort by timestamp
      const allRecords = [...records, ...storedRecords]
        .filter(r => r)
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
        .slice(0, limit);
      
      return allRecords;
    } catch (err) {
      return records.slice(-limit);
    }
  }
  
  /**
   * Generate invoice
   */
  async generateInvoice(tenantId, period = 'monthly') {
    const cost = await this.calculateUsageCost(tenantId, period);
    const history = await this.getBillingHistory(tenantId, 1000);
    
    const invoice = {
      tenantId,
      invoiceNumber: `INV-${tenantId}-${Date.now()}`,
      period,
      generatedAt: new Date().toISOString(),
      cost,
      history: history.filter(h => {
        const eventDate = new Date(h.timestamp);
        const now = new Date();
        if (period === 'monthly') {
          return eventDate.getMonth() === now.getMonth() && 
                 eventDate.getFullYear() === now.getFullYear();
        }
        return true;
      })
    };
    
    await this.recordBillingEvent(tenantId, {
      type: 'invoice',
      amount: cost.totalCost,
      description: `Invoice for ${period}`,
      metadata: { invoiceNumber: invoice.invoiceNumber }
    });
    
    return invoice;
  }
  
  /**
   * Get billing summary
   */
  async getBillingSummary(tenantId) {
    const tenant = await this.tenantManager.getTenant(tenantId);
    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }
    
    const cost = await this.calculateUsageCost(tenantId);
    const history = await this.getBillingHistory(tenantId, 100);
    const statistics = await this.tenantManager.getTenantStatistics(tenantId);
    
    return {
      tenantId,
      plan: tenant.billingPlan,
      cost,
      statistics,
      recentHistory: history.slice(0, 10),
      totalRecords: history.length
    };
  }
}

// Singleton instance
let tenantBillingInstance = null;

export function getTenantBilling() {
  if (!tenantBillingInstance) {
    tenantBillingInstance = new TenantBilling();
  }
  return tenantBillingInstance;
}

