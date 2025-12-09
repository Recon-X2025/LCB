/**
 * Metrics Registry
 * In-memory registry for storing and retrieving metrics
 */

export class MetricsRegistry {
  constructor() {
    this.metrics = new Map();
    this.history = new Map(); // Store historical data points
    this.maxHistorySize = 1000; // Keep last 1000 data points per metric
  }

  /**
   * Register a metric
   * @param {string} name - Metric name (e.g., 'cpu.usage', 'service.kv-store.requests')
   * @param {string} type - Metric type ('gauge', 'counter', 'histogram')
   * @param {string} unit - Unit of measurement ('percent', 'bytes', 'ms', 'count')
   * @param {string} description - Metric description
   */
  register(name, type = 'gauge', unit = '', description = '') {
    if (!this.metrics.has(name)) {
      this.metrics.set(name, {
        name,
        type,
        unit,
        description,
        value: type === 'counter' ? 0 : null,
        timestamp: null,
        labels: {}
      });
      this.history.set(name, []);
    }
  }

  /**
   * Set a metric value
   * @param {string} name - Metric name
   * @param {number} value - Metric value
   * @param {object} labels - Optional labels (key-value pairs)
   */
  set(name, value, labels = {}) {
    if (!this.metrics.has(name)) {
      this.register(name);
    }

    const metric = this.metrics.get(name);
    metric.value = value;
    metric.timestamp = Date.now();
    metric.labels = { ...metric.labels, ...labels };

    // Store in history
    const history = this.history.get(name) || [];
    history.push({
      value,
      timestamp: metric.timestamp,
      labels: { ...metric.labels }
    });

    // Trim history if too large
    if (history.length > this.maxHistorySize) {
      history.shift();
    }
    this.history.set(name, history);
  }

  /**
   * Increment a counter metric
   * @param {string} name - Metric name
   * @param {number} amount - Amount to increment (default: 1)
   * @param {object} labels - Optional labels
   */
  increment(name, amount = 1, labels = {}) {
    if (!this.metrics.has(name)) {
      this.register(name, 'counter');
    }

    const metric = this.metrics.get(name);
    const currentValue = metric.value || 0;
    this.set(name, currentValue + amount, labels);
  }

  /**
   * Get a metric value
   * @param {string} name - Metric name
   * @returns {object|null} - Metric object or null
   */
  get(name) {
    return this.metrics.get(name) || null;
  }

  /**
   * Get all metrics
   * @param {string} prefix - Optional prefix filter
   * @returns {Array} - Array of metric objects
   */
  getAll(prefix = '') {
    const allMetrics = Array.from(this.metrics.values());
    if (!prefix) {
      return allMetrics;
    }
    return allMetrics.filter(m => m.name.startsWith(prefix));
  }

  /**
   * Get metric history
   * @param {string} name - Metric name
   * @param {number} limit - Maximum number of data points to return
   * @returns {Array} - Array of historical data points
   */
  getHistory(name, limit = 100) {
    const history = this.history.get(name) || [];
    return history.slice(-limit);
  }

  /**
   * Get metrics by prefix with history
   * @param {string} prefix - Metric name prefix
   * @param {number} historyLimit - History limit per metric
   * @returns {object} - Object with metrics and their history
   */
  getWithHistory(prefix = '', historyLimit = 100) {
    const metrics = this.getAll(prefix);
    const result = {};

    for (const metric of metrics) {
      result[metric.name] = {
        ...metric,
        history: this.getHistory(metric.name, historyLimit)
      };
    }

    return result;
  }

  /**
   * Clear all metrics
   */
  clear() {
    this.metrics.clear();
    this.history.clear();
  }

  /**
   * Remove a metric
   * @param {string} name - Metric name
   */
  remove(name) {
    this.metrics.delete(name);
    this.history.delete(name);
  }

  /**
   * Get summary statistics
   * @returns {object} - Summary stats
   */
  getSummary() {
    const allMetrics = Array.from(this.metrics.values());
    return {
      totalMetrics: allMetrics.length,
      byType: {
        gauge: allMetrics.filter(m => m.type === 'gauge').length,
        counter: allMetrics.filter(m => m.type === 'counter').length,
        histogram: allMetrics.filter(m => m.type === 'histogram').length
      },
      byPrefix: {
        system: allMetrics.filter(m => m.name.startsWith('system.')).length,
        service: allMetrics.filter(m => m.name.startsWith('service.')).length,
        cluster: allMetrics.filter(m => m.name.startsWith('cluster.')).length
      }
    };
  }
}

// Singleton instance
let registryInstance = null;

/**
 * Get the global metrics registry instance
 * @returns {MetricsRegistry}
 */
export function getMetricsRegistry() {
  if (!registryInstance) {
    registryInstance = new MetricsRegistry();
  }
  return registryInstance;
}

