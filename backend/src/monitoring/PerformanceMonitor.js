/**
 * Performance Monitor
 * Phase 63: Performance Monitoring & Optimization
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

/**
 * Performance Monitor
 * Real-time metrics, performance profiling, bottleneck detection
 */
export class PerformanceMonitor extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.metrics = {
      api: {
        requests: 0,
        errors: 0,
        latency: [],
        throughput: 0
      },
      storage: {
        operations: 0,
        latency: [],
        errors: 0
      },
      compute: {
        executions: 0,
        latency: [],
        errors: 0
      }
    };
    this.profiles = new Map(); // operationId -> profile
    this.bottlenecks = [];
    this.monitoringInterval = null;
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    // Start monitoring
    this.startMonitoring();
    
    console.log('✓ Performance Monitor initialized');
  }
  
  /**
   * Start monitoring
   */
  startMonitoring() {
    if (this.monitoringInterval) {
      return;
    }
    
    // Monitor every 10 seconds
    this.monitoringInterval = setInterval(() => {
      this.analyzePerformance().catch(err => {
        console.error('Performance analysis error:', err);
      });
    }, 10000);
  }
  
  /**
   * Stop monitoring
   */
  stopMonitoring() {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }
  
  /**
   * Record API request
   */
  recordAPIRequest(latency, success = true) {
    this.metrics.api.requests++;
    if (!success) {
      this.metrics.api.errors++;
    }
    this.metrics.api.latency.push(latency);
    
    // Keep only last 1000 latencies
    if (this.metrics.api.latency.length > 1000) {
      this.metrics.api.latency.shift();
    }
    
    // Calculate throughput (requests per second)
    this.metrics.api.throughput = this.metrics.api.requests / (Date.now() / 1000);
  }
  
  /**
   * Record storage operation
   */
  recordStorageOperation(operation, latency, success = true) {
    this.metrics.storage.operations++;
    if (!success) {
      this.metrics.storage.errors++;
    }
    this.metrics.storage.latency.push(latency);
    
    if (this.metrics.storage.latency.length > 1000) {
      this.metrics.storage.latency.shift();
    }
  }
  
  /**
   * Record compute execution
   */
  recordComputeExecution(latency, success = true) {
    this.metrics.compute.executions++;
    if (!success) {
      this.metrics.compute.errors++;
    }
    this.metrics.compute.latency.push(latency);
    
    if (this.metrics.compute.latency.length > 1000) {
      this.metrics.compute.latency.shift();
    }
  }
  
  /**
   * Start profiling
   */
  startProfile(operationId) {
    const profile = {
      operationId,
      startTime: Date.now(),
      steps: []
    };
    
    this.profiles.set(operationId, profile);
    return profile;
  }
  
  /**
   * End profiling
   */
  endProfile(operationId) {
    const profile = this.profiles.get(operationId);
    if (!profile) {
      return null;
    }
    
    profile.endTime = Date.now();
    profile.duration = profile.endTime - profile.startTime;
    
    this.profiles.delete(operationId);
    
    this.emit('profile:completed', profile);
    
    return profile;
  }
  
  /**
   * Add profile step
   */
  addProfileStep(operationId, stepName, duration) {
    const profile = this.profiles.get(operationId);
    if (profile) {
      profile.steps.push({
        name: stepName,
        duration,
        timestamp: Date.now()
      });
    }
  }
  
  /**
   * Analyze performance
   */
  async analyzePerformance() {
    const analysis = {
      timestamp: new Date().toISOString(),
      metrics: this.getMetrics(),
      bottlenecks: this.detectBottlenecks(),
      recommendations: []
    };
    
    // Generate recommendations
    analysis.recommendations = this.generateRecommendations(analysis);
    
    this.emit('performance:analyzed', analysis);
    
    return analysis;
  }
  
  /**
   * Get metrics
   */
  getMetrics() {
    const calculateStats = (latencies) => {
      if (latencies.length === 0) return { avg: 0, min: 0, max: 0, p50: 0, p95: 0, p99: 0 };
      
      const sorted = [...latencies].sort((a, b) => a - b);
      const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
      const min = sorted[0];
      const max = sorted[sorted.length - 1];
      const p50 = sorted[Math.floor(sorted.length * 0.5)];
      const p95 = sorted[Math.floor(sorted.length * 0.95)];
      const p99 = sorted[Math.floor(sorted.length * 0.99)];
      
      return { avg, min, max, p50, p95, p99 };
    };
    
    return {
      api: {
        ...this.metrics.api,
        latency: calculateStats(this.metrics.api.latency)
      },
      storage: {
        ...this.metrics.storage,
        latency: calculateStats(this.metrics.storage.latency)
      },
      compute: {
        ...this.metrics.compute,
        latency: calculateStats(this.metrics.compute.latency)
      }
    };
  }
  
  /**
   * Detect bottlenecks
   */
  detectBottlenecks() {
    const bottlenecks = [];
    const metrics = this.getMetrics();
    
    // API latency bottleneck
    if (metrics.api.latency.p95 > 100) {
      bottlenecks.push({
        type: 'api-latency',
        severity: metrics.api.latency.p95 > 500 ? 'high' : 'medium',
        metric: 'p95',
        value: metrics.api.latency.p95,
        threshold: 100,
        message: `API p95 latency is ${metrics.api.latency.p95}ms (threshold: 100ms)`
      });
    }
    
    // Storage latency bottleneck
    if (metrics.storage.latency.p95 > 50) {
      bottlenecks.push({
        type: 'storage-latency',
        severity: metrics.storage.latency.p95 > 200 ? 'high' : 'medium',
        metric: 'p95',
        value: metrics.storage.latency.p95,
        threshold: 50,
        message: `Storage p95 latency is ${metrics.storage.latency.p95}ms (threshold: 50ms)`
      });
    }
    
    // Error rate bottleneck
    const apiErrorRate = this.metrics.api.errors / Math.max(this.metrics.api.requests, 1);
    if (apiErrorRate > 0.01) {
      bottlenecks.push({
        type: 'error-rate',
        severity: apiErrorRate > 0.05 ? 'high' : 'medium',
        metric: 'error-rate',
        value: apiErrorRate,
        threshold: 0.01,
        message: `API error rate is ${(apiErrorRate * 100).toFixed(2)}% (threshold: 1%)`
      });
    }
    
    this.bottlenecks = bottlenecks;
    return bottlenecks;
  }
  
  /**
   * Generate recommendations
   */
  generateRecommendations(analysis) {
    const recommendations = [];
    
    for (const bottleneck of analysis.bottlenecks) {
      if (bottleneck.type === 'api-latency') {
        recommendations.push({
          type: 'optimization',
          priority: bottleneck.severity === 'high' ? 'high' : 'medium',
          action: 'Optimize API endpoints',
          details: 'Consider caching, database query optimization, or async processing'
        });
      } else if (bottleneck.type === 'storage-latency') {
        recommendations.push({
          type: 'optimization',
          priority: bottleneck.severity === 'high' ? 'high' : 'medium',
          action: 'Optimize storage operations',
          details: 'Consider indexing, connection pooling, or storage engine optimization'
        });
      } else if (bottleneck.type === 'error-rate') {
        recommendations.push({
          type: 'fix',
          priority: 'high',
          action: 'Investigate and fix errors',
          details: 'Review error logs and fix root causes'
        });
      }
    }
    
    return recommendations;
  }
  
  /**
   * Get performance report
   */
  async getPerformanceReport() {
    const metrics = this.getMetrics();
    const analysis = await this.analyzePerformance();
    
    return {
      timestamp: new Date().toISOString(),
      metrics,
      bottlenecks: analysis.bottlenecks,
      recommendations: analysis.recommendations,
      summary: {
        apiLatencyP95: metrics.api.latency.p95,
        storageLatencyP95: metrics.storage.latency.p95,
        errorRate: this.metrics.api.errors / Math.max(this.metrics.api.requests, 1),
        throughput: this.metrics.api.throughput
      }
    };
  }
}

// Singleton instance
let performanceMonitorInstance = null;

export function getPerformanceMonitor() {
  if (!performanceMonitorInstance) {
    performanceMonitorInstance = new PerformanceMonitor();
  }
  return performanceMonitorInstance;
}

