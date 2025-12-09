/**
 * Lightweight Tracing System
 */

import { mkdir, appendFile } from 'fs/promises';
import { join } from 'path';
import crypto from 'crypto';

export class Tracing {
  constructor() {
    this.tracesPath = './data/traces';
    this.traces = new Map(); // traceId -> trace data
    this.initialized = false;
  }

  /**
   * Initialize tracing
   */
  async initialize() {
    await mkdir(this.tracesPath, { recursive: true });
    this.initialized = true;
    console.log('✓ Tracing initialized');
  }

  /**
   * Generate a new trace ID
   */
  generateTraceId() {
    return `trace-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
  }

  /**
   * Start a new trace
   */
  startTrace(traceId = null, parentTraceId = null) {
    const id = traceId || this.generateTraceId();
    const trace = {
      traceId: id,
      parentTraceId,
      startTime: Date.now(),
      spans: [],
      metadata: {}
    };
    this.traces.set(id, trace);
    return id;
  }

  /**
   * Add a span to a trace
   */
  addSpan(traceId, spanName, metadata = {}) {
    const trace = this.traces.get(traceId);
    if (!trace) {
      console.warn(`Trace ${traceId} not found`);
      return;
    }

    const span = {
      name: spanName,
      startTime: Date.now(),
      endTime: null,
      duration: null,
      metadata
    };

    trace.spans.push(span);
    return span;
  }

  /**
   * End a span
   */
  endSpan(traceId, spanName) {
    const trace = this.traces.get(traceId);
    if (!trace) {
      return;
    }

    const span = trace.spans.find(s => s.name === spanName && !s.endTime);
    if (span) {
      span.endTime = Date.now();
      span.duration = span.endTime - span.startTime;
    }
  }

  /**
   * End a trace
   */
  async endTrace(traceId, metadata = {}) {
    const trace = this.traces.get(traceId);
    if (!trace) {
      return;
    }

    trace.endTime = Date.now();
    trace.duration = trace.endTime - trace.startTime;
    trace.metadata = { ...trace.metadata, ...metadata };

    // Persist trace
    await this.persistTrace(trace);

    // Remove from memory after a delay
    setTimeout(() => {
      this.traces.delete(traceId);
    }, 60000); // Keep in memory for 1 minute

    return trace;
  }

  /**
   * Persist trace to file
   */
  async persistTrace(trace) {
    if (!this.initialized) {
      await this.initialize();
    }

    const traceFile = join(this.tracesPath, `${trace.traceId}.json`);
    const traceData = JSON.stringify(trace, null, 2) + '\n';

    try {
      await appendFile(traceFile, traceData, 'utf-8');
    } catch (err) {
      console.error(`Failed to persist trace ${trace.traceId}:`, err);
    }
  }

  /**
   * Get trace by ID
   */
  getTrace(traceId) {
    return this.traces.get(traceId) || null;
  }

  /**
   * Extract trace ID from headers
   */
  extractTraceId(headers) {
    return headers['x-trace-id'] || 
           headers['trace-id'] || 
           headers['x-request-id'] || 
           null;
  }

  /**
   * Create trace context for propagation
   */
  createTraceContext(traceId) {
    return {
      'x-trace-id': traceId
    };
  }
}

// Singleton instance
let tracingInstance = null;

/**
 * Get tracing instance
 */
export function getTracing() {
  if (!tracingInstance) {
    tracingInstance = new Tracing();
  }
  return tracingInstance;
}

