/**
 * Billing Aggregator - Aggregates usage data by time periods and tenants
 */

import { getBillingMeter } from './billingMeter.js';
import { getBillingStore } from './billingStore.js';

export class BillingAggregator {
  constructor() {
    this.meter = getBillingMeter();
    this.store = getBillingStore();
    this.aggregationInterval = 60000; // 1 minute
    this.aggregationTimer = null;
  }

  /**
   * Initialize aggregator
   */
  async initialize() {
    await this.store.initialize();
    
    // Listen to meter events
    this.meter.on('usage', (usageEvent) => {
      this.handleUsageEvent(usageEvent);
    });

    // Start periodic aggregation
    this.startAggregation();
    
    console.log('✓ Billing aggregator initialized');
  }

  /**
   * Handle usage event from meter
   * @param {object} usageEvent - Usage event
   */
  async handleUsageEvent(usageEvent) {
    const timestamp = new Date().toISOString();
    const period = this.getCurrentPeriod();

    // Store raw usage event
    await this.store.recordUsage({
      ...usageEvent,
      timestamp,
      period
    });
  }

  /**
   * Get current aggregation period (YYYY-MM-DD-HH-MM)
   */
  getCurrentPeriod() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hour = String(now.getHours()).padStart(2, '0');
    const minute = String(Math.floor(now.getMinutes() / 5) * 5).padStart(2, '0'); // 5-minute buckets
    
    return `${year}-${month}-${day}-${hour}-${minute}`;
  }

  /**
   * Start periodic aggregation
   */
  startAggregation() {
    if (this.aggregationTimer) {
      clearInterval(this.aggregationTimer);
    }

    this.aggregationTimer = setInterval(async () => {
      await this.aggregateCurrentPeriod();
    }, this.aggregationInterval);
  }

  /**
   * Stop aggregation
   */
  stopAggregation() {
    if (this.aggregationTimer) {
      clearInterval(this.aggregationTimer);
      this.aggregationTimer = null;
    }
  }

  /**
   * Aggregate current period
   */
  async aggregateCurrentPeriod() {
    const period = this.getCurrentPeriod();
    const metrics = this.meter.getMetrics();

    // Aggregate by tenant
    const tenantAggregates = {};

    // Aggregate compute usage
    for (const [functionId, funcData] of Object.entries(metrics.compute.functionCalls)) {
      const tenant = funcData.tenant || 'default';
      if (!tenantAggregates[tenant]) {
        tenantAggregates[tenant] = {
          compute: { ms: 0, executions: 0 },
          storage: { bytes: 0, operations: 0 },
          queue: { operations: 0, messages: 0 },
          containers: { hours: 0 },
          events: { count: 0 },
          plugins: { ms: 0, calls: 0 }
        };
      }
      tenantAggregates[tenant].compute.ms += funcData.totalTime;
      tenantAggregates[tenant].compute.executions += funcData.count;
    }

    // Aggregate plugin usage
    for (const [pluginId, pluginData] of Object.entries(metrics.plugins.pluginUsage)) {
      const tenant = pluginData.tenant || 'default';
      if (!tenantAggregates[tenant]) {
        tenantAggregates[tenant] = {
          compute: { ms: 0, executions: 0 },
          storage: { bytes: 0, operations: 0 },
          queue: { operations: 0, messages: 0 },
          containers: { hours: 0 },
          events: { count: 0 },
          plugins: { ms: 0, calls: 0 }
        };
      }
      tenantAggregates[tenant].plugins.ms += pluginData.executionTime;
      tenantAggregates[tenant].plugins.calls += pluginData.calls;
    }

    // Store aggregated data
    for (const [tenant, aggregates] of Object.entries(tenantAggregates)) {
      await this.store.recordAggregate(tenant, period, aggregates);
    }
  }

  /**
   * Get usage summary
   * @param {string} tenant - Tenant identifier (optional)
   * @param {string} startDate - Start date (ISO string)
   * @param {string} endDate - End date (ISO string)
   * @returns {Promise<object>} - Usage summary
   */
  async getUsageSummary(tenant = null, startDate = null, endDate = null) {
    const metrics = this.meter.getMetrics();
    const aggregates = await this.store.getAggregates(tenant, startDate, endDate);

    return {
      current: metrics,
      aggregates,
      summary: {
        totalComputeMs: metrics.compute.totalExecutionTime,
        totalStorageBytes: metrics.storage.totalBytes,
        totalQueueOps: metrics.queue.pushOperations + metrics.queue.popOperations,
        totalContainerHours: metrics.containers.containerHours,
        totalEvents: metrics.events.eventsEmitted
      }
    };
  }

  /**
   * Get tenant usage
   * @param {string} tenant - Tenant identifier
   * @param {string} startDate - Start date (ISO string)
   * @param {string} endDate - End date (ISO string)
   * @returns {Promise<object>} - Tenant usage data
   */
  async getTenantUsage(tenant, startDate = null, endDate = null) {
    const aggregates = await this.store.getAggregates(tenant, startDate, endDate);
    const rawUsage = await this.store.getRawUsage(tenant, startDate, endDate);

    return {
      tenant,
      aggregates,
      rawUsage,
      summary: aggregates.reduce((acc, agg) => {
        acc.computeMs += agg.compute?.ms || 0;
        acc.computeExecutions += agg.compute?.executions || 0;
        acc.storageBytes += agg.storage?.bytes || 0;
        acc.storageOps += agg.storage?.operations || 0;
        acc.queueOps += agg.queue?.operations || 0;
        acc.queueMessages += agg.queue?.messages || 0;
        acc.containerHours += agg.containers?.hours || 0;
        acc.events += agg.events?.count || 0;
        acc.pluginMs += agg.plugins?.ms || 0;
        acc.pluginCalls += agg.plugins?.calls || 0;
        return acc;
      }, {
        computeMs: 0,
        computeExecutions: 0,
        storageBytes: 0,
        storageOps: 0,
        queueOps: 0,
        queueMessages: 0,
        containerHours: 0,
        events: 0,
        pluginMs: 0,
        pluginCalls: 0
      })
    };
  }
}

// Singleton instance
let aggregatorInstance = null;

/**
 * Get the global billing aggregator instance
 * @returns {BillingAggregator}
 */
export function getBillingAggregator() {
  if (!aggregatorInstance) {
    aggregatorInstance = new BillingAggregator();
  }
  return aggregatorInstance;
}

