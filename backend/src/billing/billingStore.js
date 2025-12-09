/**
 * Billing Store - Persistent storage for billing data
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { addTenantPrefix } from '../auth/TenantIsolation.js';

export class BillingStore {
  constructor() {
    this.storageManager = null;
  }

  /**
   * Initialize store
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    console.log('✓ Billing store initialized');
  }

  /**
   * Record raw usage event
   * @param {object} usageEvent - Usage event
   */
  async recordUsage(usageEvent) {
    const { tenant = 'default', timestamp, type } = usageEvent;
    const key = `billing.usage.${tenant}.${timestamp}.${type}.${Date.now()}`;
    
    // Store with limited retention (last 30 days)
    await this.storageManager.put(key, {
      ...usageEvent,
      storedAt: new Date().toISOString()
    });
  }

  /**
   * Record aggregated usage
   * @param {string} tenant - Tenant identifier
   * @param {string} period - Period identifier (YYYY-MM-DD-HH-MM)
   * @param {object} aggregates - Aggregated data
   */
  async recordAggregate(tenant, period, aggregates) {
    const key = addTenantPrefix(`billing.aggregate.${period}`, tenant, 'billing');
    
    await this.storageManager.put(key, {
      tenant,
      period,
      aggregates,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Get aggregated usage
   * @param {string} tenant - Tenant identifier (null for all)
   * @param {string} startDate - Start date (ISO string)
   * @param {string} endDate - End date (ISO string)
   * @returns {Promise<Array>} - Array of aggregates
   */
  async getAggregates(tenant = null, startDate = null, endDate = null) {
    const prefix = tenant
      ? addTenantPrefix('billing.aggregate.', tenant, 'billing')
      : 'billing.aggregate.';
    
    const keys = await this.storageManager.list(prefix);
    const aggregates = [];

    for (const key of keys) {
      const data = await this.storageManager.get(key);
      if (data && data.aggregates) {
        // Filter by date range if provided
        if (startDate || endDate) {
          const timestamp = new Date(data.timestamp);
          if (startDate && timestamp < new Date(startDate)) continue;
          if (endDate && timestamp > new Date(endDate)) continue;
        }
        aggregates.push(data);
      }
    }

    // Sort by timestamp
    aggregates.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    return aggregates;
  }

  /**
   * Get raw usage events
   * @param {string} tenant - Tenant identifier
   * @param {string} startDate - Start date (ISO string)
   * @param {string} endDate - End date (ISO string)
   * @param {number} limit - Maximum number of events
   * @returns {Promise<Array>} - Array of usage events
   */
  async getRawUsage(tenant = 'default', startDate = null, endDate = null, limit = 1000) {
    const prefix = addTenantPrefix('billing.usage.', tenant, 'billing');
    const keys = await this.storageManager.list(prefix);
    const events = [];

    for (const key of keys) {
      const data = await this.storageManager.get(key);
      if (data) {
        // Filter by date range if provided
        if (startDate || endDate) {
          const timestamp = new Date(data.timestamp);
          if (startDate && timestamp < new Date(startDate)) continue;
          if (endDate && timestamp > new Date(endDate)) continue;
        }
        events.push(data);
      }
    }

    // Sort by timestamp (newest first) and limit
    events.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return events.slice(0, limit);
  }

  /**
   * Get usage data for CSV export
   * @param {string} tenant - Tenant identifier (null for all)
   * @param {string} startDate - Start date (ISO string)
   * @param {string} endDate - End date (ISO string)
   * @returns {Promise<Array>} - Array of usage records for CSV
   */
  async getUsageForExport(tenant = null, startDate = null, endDate = null) {
    const aggregates = await this.getAggregates(tenant, startDate, endDate);
    
    return aggregates.map(agg => ({
      tenant: agg.tenant,
      period: agg.period,
      timestamp: agg.timestamp,
      computeMs: agg.aggregates.compute?.ms || 0,
      computeExecutions: agg.aggregates.compute?.executions || 0,
      storageBytes: agg.aggregates.storage?.bytes || 0,
      storageOps: agg.aggregates.storage?.operations || 0,
      queueOps: agg.aggregates.queue?.operations || 0,
      queueMessages: agg.aggregates.queue?.messages || 0,
      containerHours: agg.aggregates.containers?.hours || 0,
      events: agg.aggregates.events?.count || 0,
      pluginMs: agg.aggregates.plugins?.ms || 0,
      pluginCalls: agg.aggregates.plugins?.calls || 0
    }));
  }
}

// Singleton instance
let storeInstance = null;

/**
 * Get the global billing store instance
 * @returns {BillingStore}
 */
export function getBillingStore() {
  if (!storeInstance) {
    storeInstance = new BillingStore();
  }
  return storeInstance;
}

