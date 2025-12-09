/**
 * Observability Manager
 * Phase 67: Advanced Logging & Observability
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getAuditLogger } from '../audit/AuditLogger.js';

/**
 * Observability Manager
 * Structured logging, distributed tracing, log aggregation
 */
export class ObservabilityManager extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.auditLogger = null;
    this.traces = new Map(); // traceId -> trace
    this.logs = [];
    this.spans = new Map(); // spanId -> span
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    this.auditLogger = getAuditLogger();
    await this.auditLogger.initialize();
    
    console.log('✓ Observability Manager initialized');
  }
  
  /**
   * Create trace
   */
  createTrace(traceId, operation) {
    const trace = {
      traceId,
      operation,
      startTime: Date.now(),
      spans: [],
      status: 'active'
    };
    
    this.traces.set(traceId, trace);
    
    return trace;
  }
  
  /**
   * Start span
   */
  startSpan(traceId, spanId, name, parentSpanId = null) {
    const span = {
      spanId,
      traceId,
      name,
      parentSpanId,
      startTime: Date.now(),
      endTime: null,
      duration: null,
      tags: {},
      logs: []
    };
    
    this.spans.set(spanId, span);
    
    const trace = this.traces.get(traceId);
    if (trace) {
      trace.spans.push(spanId);
    }
    
    return span;
  }
  
  /**
   * End span
   */
  endSpan(spanId, status = 'success') {
    const span = this.spans.get(spanId);
    if (!span) {
      return null;
    }
    
    span.endTime = Date.now();
    span.duration = span.endTime - span.startTime;
    span.status = status;
    
    return span;
  }
  
  /**
   * Add span tag
   */
  addSpanTag(spanId, key, value) {
    const span = this.spans.get(spanId);
    if (span) {
      span.tags[key] = value;
    }
  }
  
  /**
   * Add span log
   */
  addSpanLog(spanId, message, level = 'info') {
    const span = this.spans.get(spanId);
    if (span) {
      span.logs.push({
        message,
        level,
        timestamp: new Date().toISOString()
      });
    }
  }
  
  /**
   * Complete trace
   */
  completeTrace(traceId, status = 'success') {
    const trace = this.traces.get(traceId);
    if (!trace) {
      return null;
    }
    
    trace.endTime = Date.now();
    trace.duration = trace.endTime - trace.startTime;
    trace.status = status;
    
    this.emit('trace:completed', trace);
    
    return trace;
  }
  
  /**
   * Structured log
   */
  log(level, message, metadata = {}) {
    const logEntry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      ...metadata
    };
    
    this.logs.push(logEntry);
    
    // Keep only last 10000 logs
    if (this.logs.length > 10000) {
      this.logs.shift();
    }
    
    this.emit('log', logEntry);
    
    return logEntry;
  }
  
  /**
   * Get trace
   */
  getTrace(traceId) {
    const trace = this.traces.get(traceId);
    if (!trace) {
      return null;
    }
    
    const spans = trace.spans.map(spanId => this.spans.get(spanId)).filter(s => s);
    
    return {
      ...trace,
      spans
    };
  }
  
  /**
   * Search traces
   */
  searchTraces(filters = {}) {
    let traces = Array.from(this.traces.values());
    
    if (filters.operation) {
      traces = traces.filter(t => t.operation === filters.operation);
    }
    
    if (filters.status) {
      traces = traces.filter(t => t.status === filters.status);
    }
    
    if (filters.startTime) {
      traces = traces.filter(t => t.startTime >= filters.startTime);
    }
    
    if (filters.endTime) {
      traces = traces.filter(t => t.startTime <= filters.endTime);
    }
    
    return traces.sort((a, b) => b.startTime - a.startTime);
  }
  
  /**
   * Search logs
   */
  searchLogs(filters = {}) {
    let logs = [...this.logs];
    
    if (filters.level) {
      logs = logs.filter(l => l.level === filters.level);
    }
    
    if (filters.message) {
      logs = logs.filter(l => l.message.includes(filters.message));
    }
    
    if (filters.startTime) {
      logs = logs.filter(l => new Date(l.timestamp) >= new Date(filters.startTime));
    }
    
    if (filters.endTime) {
      logs = logs.filter(l => new Date(l.timestamp) <= new Date(filters.endTime));
    }
    
    return logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }
  
  /**
   * Get observability summary
   */
  getSummary() {
    const activeTraces = Array.from(this.traces.values()).filter(t => t.status === 'active').length;
    const completedTraces = Array.from(this.traces.values()).filter(t => t.status !== 'active').length;
    
    const logsByLevel = {};
    for (const log of this.logs) {
      logsByLevel[log.level] = (logsByLevel[log.level] || 0) + 1;
    }
    
    return {
      traces: {
        active: activeTraces,
        completed: completedTraces,
        total: this.traces.size
      },
      spans: {
        total: this.spans.size
      },
      logs: {
        total: this.logs.length,
        byLevel: logsByLevel
      }
    };
  }
}

// Singleton instance
let observabilityManagerInstance = null;

export function getObservabilityManager() {
  if (!observabilityManagerInstance) {
    observabilityManagerInstance = new ObservabilityManager();
  }
  return observabilityManagerInstance;
}

