/**
 * Prometheus Metrics Exporter
 */

import { getMetricsRegistry } from '../monitoring/metricsRegistry.js';
import { getServiceMetrics } from '../monitoring/serviceMetrics.js';
import { getSystemMetrics } from '../monitoring/systemMetrics.js';

export class PrometheusMetrics {
  constructor() {
    this.metricsRegistry = null;
    this.serviceMetrics = null;
    this.systemMetrics = null;
  }

  /**
   * Initialize metrics exporter
   */
  async initialize() {
    this.metricsRegistry = getMetricsRegistry();
    this.serviceMetrics = getServiceMetrics();
    this.systemMetrics = getSystemMetrics();
  }

  /**
   * Export metrics in Prometheus format
   */
  async export() {
    const lines = [];

    // System metrics
    const systemData = this.systemMetrics.getMetrics();
    if (systemData) {
      lines.push(`# HELP lcb_system_cpu_percent CPU usage percentage`);
      lines.push(`# TYPE lcb_system_cpu_percent gauge`);
      lines.push(`lcb_system_cpu_percent ${systemData.cpuPercent || 0}`);

      lines.push(`# HELP lcb_system_memory_used_bytes Memory used in bytes`);
      lines.push(`# TYPE lcb_system_memory_used_bytes gauge`);
      lines.push(`lcb_system_memory_used_bytes ${systemData.memoryUsed || 0}`);

      lines.push(`# HELP lcb_system_memory_total_bytes Total memory in bytes`);
      lines.push(`# TYPE lcb_system_memory_total_bytes gauge`);
      lines.push(`lcb_system_memory_total_bytes ${systemData.memoryTotal || 0}`);

      lines.push(`# HELP lcb_system_uptime_seconds System uptime in seconds`);
      lines.push(`# TYPE lcb_system_uptime_seconds gauge`);
      lines.push(`lcb_system_uptime_seconds ${systemData.uptime || 0}`);

      lines.push(`# HELP lcb_system_load_average Load average`);
      lines.push(`# TYPE lcb_system_load_average gauge`);
      lines.push(`lcb_system_load_average ${systemData.loadAverage || 0}`);
    }

    // Service metrics
    const serviceData = this.serviceMetrics.getMetrics();
    if (serviceData) {
      for (const [serviceName, metrics] of Object.entries(serviceData)) {
        const labels = `service="${serviceName}"`;

        lines.push(`# HELP lcb_service_requests_total Total number of requests`);
        lines.push(`# TYPE lcb_service_requests_total counter`);
        lines.push(`lcb_service_requests_total{${labels}} ${metrics.requests || 0}`);

        lines.push(`# HELP lcb_service_errors_total Total number of errors`);
        lines.push(`# TYPE lcb_service_errors_total counter`);
        lines.push(`lcb_service_errors_total{${labels}} ${metrics.errors || 0}`);

        lines.push(`# HELP lcb_service_latency_seconds Request latency in seconds`);
        lines.push(`# TYPE lcb_service_latency_seconds histogram`);
        if (metrics.latency) {
          const latencyMs = metrics.latency;
          lines.push(`lcb_service_latency_seconds{${labels}} ${latencyMs / 1000}`);
        }
      }
    }

    // Queue metrics
    const queueMetrics = this.metricsRegistry.getMetric('queue.depth');
    if (queueMetrics) {
      const queueData = queueMetrics.getCurrentValue();
      lines.push(`# HELP lcb_queue_depth Queue depth`);
      lines.push(`# TYPE lcb_queue_depth gauge`);
      for (const [queueName, depth] of Object.entries(queueData || {})) {
        lines.push(`lcb_queue_depth{queue="${queueName}"} ${depth || 0}`);
      }
    }

    // Function execution metrics
    const functionMetrics = this.metricsRegistry.getMetric('function.execution_time');
    if (functionMetrics) {
      const functionData = functionMetrics.getCurrentValue();
      lines.push(`# HELP lcb_function_execution_time_seconds Function execution time in seconds`);
      lines.push(`# TYPE lcb_function_execution_time_seconds histogram`);
      for (const [functionId, time] of Object.entries(functionData || {})) {
        lines.push(`lcb_function_execution_time_seconds{function="${functionId}"} ${(time || 0) / 1000}`);
      }
    }

    // KV operations
    const kvOps = this.metricsRegistry.getMetric('kv.ops_per_sec');
    if (kvOps) {
      const kvData = kvOps.getCurrentValue();
      lines.push(`# HELP lcb_kv_ops_per_sec KV operations per second`);
      lines.push(`# TYPE lcb_kv_ops_per_sec gauge`);
      lines.push(`lcb_kv_ops_per_sec ${kvData || 0}`);
    }

    // Service uptime
    const uptimeMetrics = this.metricsRegistry.getMetric('service.uptime');
    if (uptimeMetrics) {
      const uptimeData = uptimeMetrics.getCurrentValue();
      lines.push(`# HELP lcb_service_uptime_seconds Service uptime in seconds`);
      lines.push(`# TYPE lcb_service_uptime_seconds gauge`);
      for (const [serviceName, uptime] of Object.entries(uptimeData || {})) {
        lines.push(`lcb_service_uptime_seconds{service="${serviceName}"} ${uptime || 0}`);
      }
    }

    return lines.join('\n') + '\n';
  }
}

// Singleton instance
let prometheusMetricsInstance = null;

/**
 * Get Prometheus metrics exporter instance
 */
export function getPrometheusMetrics() {
  if (!prometheusMetricsInstance) {
    prometheusMetricsInstance = new PrometheusMetrics();
  }
  return prometheusMetricsInstance;
}

