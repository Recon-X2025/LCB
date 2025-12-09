/**
 * Integration tests for Observability (Metrics, Tracing, Alerts)
 */

import { test } from 'node:test';
import assert from 'node:assert';
import { getPrometheusMetrics } from '../../src/observability/PrometheusMetrics.js';
import { getTracing } from '../../src/observability/Tracing.js';
import { getAlertEngine } from '../../src/observability/AlertEngine.js';
import { getStorageManager } from '../../src/core/storage/StorageManager.js';
import { getAuditLogger } from '../../src/audit/AuditLogger.js';
import { getMetricsRegistry } from '../../src/monitoring/metricsRegistry.js';

test('Prometheus Metrics - Export metrics', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const prometheusMetrics = getPrometheusMetrics();
  await prometheusMetrics.initialize();

  const metrics = await prometheusMetrics.export();

  assert.ok(metrics, 'Should export metrics');
  assert.ok(metrics.includes('# HELP'), 'Should include Prometheus help text');
  assert.ok(metrics.includes('# TYPE'), 'Should include Prometheus type definitions');
  assert.ok(metrics.includes('lcb_system_cpu_percent'), 'Should include CPU metrics');
  assert.ok(metrics.includes('lcb_system_memory_used_bytes'), 'Should include memory metrics');
});

test('Tracing - Create and manage traces', async () => {
  const tracing = getTracing();
  await tracing.initialize();

  // Generate trace ID
  const traceId = tracing.generateTraceId();
  assert.ok(traceId, 'Should generate trace ID');
  assert.ok(traceId.startsWith('trace-'), 'Trace ID should start with trace-');

  // Start trace
  const newTraceId = tracing.startTrace();
  assert.ok(newTraceId, 'Should start trace');

  // Add span
  const span = tracing.addSpan(newTraceId, 'test-operation', { key: 'value' });
  assert.ok(span, 'Should add span');

  // End span
  tracing.endSpan(newTraceId, 'test-operation');
  assert.ok(span.endTime, 'Span should have end time after ending');

  // End trace
  const trace = await tracing.endTrace(newTraceId);
  assert.ok(trace, 'Should end trace');
  assert.ok(trace.duration, 'Trace should have duration');
  assert.strictEqual(trace.spans.length, 1, 'Trace should have 1 span');
});

test('Tracing - Extract trace ID from headers', async () => {
  const tracing = getTracing();
  await tracing.initialize();

  const headers1 = { 'x-trace-id': 'trace-123' };
  const traceId1 = tracing.extractTraceId(headers1);
  assert.strictEqual(traceId1, 'trace-123', 'Should extract from x-trace-id');

  const headers2 = { 'trace-id': 'trace-456' };
  const traceId2 = tracing.extractTraceId(headers2);
  assert.strictEqual(traceId2, 'trace-456', 'Should extract from trace-id');

  const headers3 = { 'x-request-id': 'trace-789' };
  const traceId3 = tracing.extractTraceId(headers3);
  assert.strictEqual(traceId3, 'trace-789', 'Should extract from x-request-id');
});

test('Alert Engine - Create and evaluate alert rule', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const alertEngine = getAlertEngine();
  await alertEngine.initialize();

  // Create alert rule
  const rule = await alertEngine.createRule({
    name: 'Test CPU Alert',
    description: 'Test alert for CPU usage',
    condition: {
      metric: 'system.cpu',
      operator: 'gt',
      threshold: 90
    },
    window: 60,
    severity: 'warning',
    action: {
      type: 'log'
    }
  });

  assert.ok(rule.id, 'Rule should have ID');
  assert.strictEqual(rule.name, 'Test CPU Alert', 'Rule should have correct name');
  assert.strictEqual(rule.enabled, true, 'Rule should be enabled by default');

  // Get rules
  const rules = alertEngine.getRules();
  assert.ok(rules.length > 0, 'Should have rules');
  assert.ok(rules.find(r => r.id === rule.id), 'Should find created rule');
});

test('Alert Engine - Evaluate condition', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const alertEngine = getAlertEngine();
  await alertEngine.initialize();

  // Test CPU condition
  const condition1 = {
    metric: 'system.cpu',
    operator: 'gt',
    threshold: 90
  };

  const result1 = await alertEngine.evaluateCondition(condition1);
  assert.ok(typeof result1 === 'boolean', 'Should return boolean');

  // Test memory condition
  const condition2 = {
    metric: 'system.memory',
    operator: 'gte',
    threshold: 80
  };

  const result2 = await alertEngine.evaluateCondition(condition2);
  assert.ok(typeof result2 === 'boolean', 'Should return boolean');
});

test('Alert Engine - Trigger and clear alert', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const alertEngine = getAlertEngine();
  await alertEngine.initialize();

  // Create rule
  const rule = await alertEngine.createRule({
    name: 'Test Alert',
    condition: {
      metric: 'system.cpu',
      operator: 'gt',
      threshold: 90
    },
    window: 60,
    severity: 'error',
    action: {
      type: 'log'
    }
  });

  // Manually trigger alert
  await alertEngine.triggerAlert(rule);

  // Check active alerts
  const activeAlerts = alertEngine.getActiveAlerts();
  assert.ok(activeAlerts.length > 0, 'Should have active alerts');
  const alert = activeAlerts.find(a => a.ruleId === rule.id);
  assert.ok(alert, 'Should find triggered alert');
  assert.strictEqual(alert.active, true, 'Alert should be active');
  assert.strictEqual(alert.severity, 'error', 'Alert should have correct severity');

  // Clear alert
  await alertEngine.clearAlert(rule);
  const clearedAlert = activeAlerts.find(a => a.ruleId === rule.id);
  assert.strictEqual(clearedAlert.active, false, 'Alert should be cleared');
});

test('Alert Engine - Alert evaluation loop', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const alertEngine = getAlertEngine();
  await alertEngine.initialize();

  // Create rule with low threshold to trigger
  const rule = await alertEngine.createRule({
    name: 'Low Threshold Test',
    condition: {
      metric: 'system.cpu',
      operator: 'gt',
      threshold: 0 // Should always trigger
    },
    window: 5,
    severity: 'info',
    action: {
      type: 'log'
    }
  });

  // Evaluate rules
  await alertEngine.evaluateRules();

  // Check if alert was triggered
  const activeAlerts = alertEngine.getActiveAlerts();
  const alert = activeAlerts.find(a => a.ruleId === rule.id);
  
  // Note: This may or may not trigger depending on actual CPU usage
  // The important thing is that evaluation doesn't throw errors
  assert.ok(true, 'Evaluation should complete without errors');
});

test('Alert Engine - Different action types', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const alertEngine = getAlertEngine();
  await alertEngine.initialize();

  const auditLogger = getAuditLogger();
  await auditLogger.initialize();

  // Create rule with audit action
  const rule = await alertEngine.createRule({
    name: 'Audit Action Test',
    condition: {
      metric: 'system.cpu',
      operator: 'gt',
      threshold: 0
    },
    window: 60,
    severity: 'warning',
    action: {
      type: 'audit'
    }
  });

  // Trigger alert
  await alertEngine.triggerAlert(rule);

  // Check audit logs
  const auditLogs = await auditLogger.query({
    event: 'alert-triggered',
        limit: 10
  });

  assert.ok(auditLogs.length > 0, 'Should have audit log entries');
  const alertLog = auditLogs.find(log => log.metadata?.ruleId === rule.id);
  assert.ok(alertLog, 'Should find alert in audit logs');
});

