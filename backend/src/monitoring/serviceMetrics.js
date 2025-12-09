/**
 * Service Metrics Collector
 * Tracks per-service statistics: requests, errors, latency
 */

import { getMetricsRegistry } from './metricsRegistry.js';

const serviceStats = new Map(); // Track per-service statistics

/**
 * Record a service request
 * @param {string} serviceId - Service identifier
 * @param {number} latency - Request latency in milliseconds
 * @param {boolean} success - Whether the request was successful
 */
export function recordServiceRequest(serviceId, latency, success = true) {
  const registry = getMetricsRegistry();
  
  // Initialize service stats if not exists
  if (!serviceStats.has(serviceId)) {
    serviceStats.set(serviceId, {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      totalLatency: 0,
      minLatency: Infinity,
      maxLatency: 0,
      lastRequestTime: null
    });
  }

  const stats = serviceStats.get(serviceId);
  stats.totalRequests++;
  stats.lastRequestTime = Date.now();

  if (success) {
    stats.successfulRequests++;
  } else {
    stats.failedRequests++;
  }

  // Latency tracking
  stats.totalLatency += latency;
  stats.minLatency = Math.min(stats.minLatency, latency);
  stats.maxLatency = Math.max(stats.maxLatency, latency);

  // Update metrics
  registry.set(`service.${serviceId}.requests.total`, stats.totalRequests, { unit: 'count' });
  registry.set(`service.${serviceId}.requests.success`, stats.successfulRequests, { unit: 'count' });
  registry.set(`service.${serviceId}.requests.failed`, stats.failedRequests, { unit: 'count' });
  registry.set(`service.${serviceId}.requests.rate`, calculateRequestRate(serviceId), { unit: 'req/s' });
  
  const avgLatency = stats.totalRequests > 0 ? stats.totalLatency / stats.totalRequests : 0;
  registry.set(`service.${serviceId}.latency.avg`, Math.round(avgLatency * 100) / 100, { unit: 'ms' });
  registry.set(`service.${serviceId}.latency.min`, stats.minLatency === Infinity ? 0 : stats.minLatency, { unit: 'ms' });
  registry.set(`service.${serviceId}.latency.max`, stats.maxLatency, { unit: 'ms' });
  registry.set(`service.${serviceId}.latency.current`, latency, { unit: 'ms' });

  const errorRate = stats.totalRequests > 0 ? (stats.failedRequests / stats.totalRequests) * 100 : 0;
  registry.set(`service.${serviceId}.error.rate`, Math.round(errorRate * 100) / 100, { unit: 'percent' });
}

/**
 * Record a service error
 * @param {string} serviceId - Service identifier
 * @param {string} errorType - Type of error
 */
export function recordServiceError(serviceId, errorType = 'unknown') {
  const registry = getMetricsRegistry();
  registry.increment(`service.${serviceId}.errors.${errorType}`, 1);
  registry.increment(`service.${serviceId}.errors.total`, 1);
}

/**
 * Record KV store operations
 * @param {string} operation - Operation type (get, set, delete, list)
 * @param {number} latency - Operation latency in milliseconds
 */
export function recordKVOperation(operation, latency) {
  const registry = getMetricsRegistry();
  registry.increment(`service.kv-store.operations.${operation}`, 1);
  registry.set(`service.kv-store.latency.${operation}`, latency, { unit: 'ms' });
  registry.increment(`service.kv-store.operations.total`, 1);
  
  // Calculate ops/sec
  const opsPerSec = calculateOpsPerSecond('kv-store');
  registry.set('service.kv-store.ops_per_sec', opsPerSec, { unit: 'ops/s' });
}

/**
 * Record queue operations
 * @param {string} queueName - Queue name
 * @param {string} operation - Operation type (enqueue, dequeue)
 * @param {number} queueDepth - Current queue depth
 */
export function recordQueueOperation(queueName, operation, queueDepth) {
  const registry = getMetricsRegistry();
  registry.increment(`service.queue.${queueName}.operations.${operation}`, 1);
  registry.set(`service.queue.${queueName}.depth`, queueDepth, { unit: 'count' });
  
  // Track overall queue depth
  const totalDepth = calculateTotalQueueDepth();
  registry.set('service.queue.total_depth', totalDepth, { unit: 'count' });
}

/**
 * Record file storage operations
 * @param {string} operation - Operation type (upload, download, delete)
 * @param {number} size - File size in bytes
 * @param {number} latency - Operation latency in milliseconds
 */
export function recordFileStorageOperation(operation, size, latency) {
  const registry = getMetricsRegistry();
  registry.increment(`service.file-storage.operations.${operation}`, 1);
  registry.increment(`service.file-storage.bytes.${operation}`, size);
  registry.set(`service.file-storage.latency.${operation}`, latency, { unit: 'ms' });
}

/**
 * Calculate request rate for a service
 * @param {string} serviceId - Service identifier
 * @returns {number} - Requests per second
 */
function calculateRequestRate(serviceId) {
  const stats = serviceStats.get(serviceId);
  if (!stats || !stats.lastRequestTime) return 0;

  // Simple calculation: use last 10 seconds window
  // In production, you'd use a sliding window
  const windowMs = 10000;
  const now = Date.now();
  const windowStart = now - windowMs;

  // This is simplified - in production, track requests in time windows
  return stats.totalRequests / (stats.lastRequestTime ? (now - (stats.lastRequestTime - windowMs)) / 1000 : 1);
}

/**
 * Calculate operations per second for a service
 * @param {string} serviceId - Service identifier
 * @returns {number} - Operations per second
 */
function calculateOpsPerSecond(serviceId) {
  const registry = getMetricsRegistry();
  const totalOps = registry.get(`service.${serviceId}.operations.total`);
  if (!totalOps || !totalOps.timestamp) return 0;

  // Simplified calculation
  const timeWindow = 10; // seconds
  return totalOps.value / timeWindow;
}

/**
 * Calculate total queue depth across all queues
 * @returns {number} - Total queue depth
 */
function calculateTotalQueueDepth() {
  const registry = getMetricsRegistry();
  const queueMetrics = registry.getAll('service.queue.');
  let total = 0;

  for (const metric of queueMetrics) {
    if (metric.name.endsWith('.depth')) {
      total += metric.value || 0;
    }
  }

  return total;
}

/**
 * Get service metrics
 * @param {string} serviceId - Optional service ID filter
 * @returns {object} - Service metrics object
 */
export function getServiceMetrics(serviceId = null) {
  const registry = getMetricsRegistry();
  const prefix = serviceId ? `service.${serviceId}.` : 'service.';
  const serviceMetrics = registry.getWithHistory(prefix, 100);

  // Get all service stats
  const services = {};
  for (const [id, stats] of serviceStats.entries()) {
    if (!serviceId || id === serviceId) {
      services[id] = {
        totalRequests: stats.totalRequests,
        successfulRequests: stats.successfulRequests,
        failedRequests: stats.failedRequests,
        avgLatency: stats.totalRequests > 0 ? stats.totalLatency / stats.totalRequests : 0,
        minLatency: stats.minLatency === Infinity ? 0 : stats.minLatency,
        maxLatency: stats.maxLatency,
        lastRequestTime: stats.lastRequestTime
      };
    }
  }

  return {
    timestamp: Date.now(),
    metrics: serviceMetrics,
    services,
    summary: {
      totalServices: serviceStats.size,
      totalRequests: Array.from(serviceStats.values()).reduce((sum, s) => sum + s.totalRequests, 0),
      totalErrors: Array.from(serviceStats.values()).reduce((sum, s) => sum + s.failedRequests, 0)
    }
  };
}

/**
 * Reset service metrics
 * @param {string} serviceId - Optional service ID to reset (resets all if not provided)
 */
export function resetServiceMetrics(serviceId = null) {
  if (serviceId) {
    serviceStats.delete(serviceId);
    const registry = getMetricsRegistry();
    const prefix = `service.${serviceId}.`;
    const metrics = registry.getAll(prefix);
    for (const metric of metrics) {
      registry.remove(metric.name);
    }
  } else {
    serviceStats.clear();
    const registry = getMetricsRegistry();
    const serviceMetrics = registry.getAll('service.');
    for (const metric of serviceMetrics) {
      registry.remove(metric.name);
    }
  }
}

