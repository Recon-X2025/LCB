/**
 * Alert Engine - Simple DSL for alert rules
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { getAuditLogger } from '../audit/AuditLogger.js';
import { getMetricsRegistry } from '../monitoring/metricsRegistry.js';
import { getSystemMetrics } from '../monitoring/systemMetrics.js';
import { getServiceMetrics } from '../monitoring/serviceMetrics.js';
import { EventEmitter } from 'events';

export class AlertEngine extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.auditLogger = null;
    this.rules = [];
    this.activeAlerts = new Map(); // ruleId -> alert state
    this.evaluationInterval = null;
  }

  /**
   * Initialize alert engine
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    this.auditLogger = getAuditLogger();
    await this.auditLogger.initialize();

    // Load alert rules
    await this.loadRules();

    // Start evaluation loop
    this.startEvaluation();

    console.log('✓ Alert engine initialized');
  }

  /**
   * Load alert rules from storage
   */
  async loadRules() {
    try {
      const rulesData = await this.storageManager.get('alerts:rules') || [];
      this.rules = rulesData;
      console.log(`✓ Loaded ${this.rules.length} alert rules`);
    } catch (err) {
      console.warn('Failed to load alert rules:', err.message);
      this.rules = [];
    }
  }

  /**
   * Save alert rules to storage
   */
  async saveRules() {
    await this.storageManager.put('alerts:rules', this.rules);
  }

  /**
   * Create an alert rule
   */
  async createRule(rule) {
    const ruleId = `alert-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const newRule = {
      id: ruleId,
      name: rule.name,
      description: rule.description || '',
      condition: rule.condition,
      window: rule.window || 60, // seconds
      severity: rule.severity || 'warning', // 'info', 'warning', 'error', 'critical'
      action: rule.action || { type: 'log' },
      enabled: rule.enabled !== false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.rules.push(newRule);
    await this.saveRules();

    return newRule;
  }

  /**
   * Update an alert rule
   */
  async updateRule(ruleId, updates) {
    const ruleIndex = this.rules.findIndex(r => r.id === ruleId);
    if (ruleIndex === -1) {
      throw new Error(`Alert rule ${ruleId} not found`);
    }

    this.rules[ruleIndex] = {
      ...this.rules[ruleIndex],
      ...updates,
      updatedAt: new Date().toISOString()
    };

    await this.saveRules();
    return this.rules[ruleIndex];
  }

  /**
   * Delete an alert rule
   */
  async deleteRule(ruleId) {
    const ruleIndex = this.rules.findIndex(r => r.id === ruleId);
    if (ruleIndex === -1) {
      throw new Error(`Alert rule ${ruleId} not found`);
    }

    this.rules.splice(ruleIndex, 1);
    await this.saveRules();

    // Clear active alert if exists
    this.activeAlerts.delete(ruleId);
  }

  /**
   * Get all alert rules
   */
  getRules() {
    return this.rules;
  }

  /**
   * Get active alerts
   */
  getActiveAlerts() {
    return Array.from(this.activeAlerts.values());
  }

  /**
   * Evaluate a condition
   */
  async evaluateCondition(condition) {
    const { metric, operator, threshold, metricPath } = condition;

    try {
      let value = null;

      // Get metric value
      if (metric === 'system.cpu') {
        const systemMetrics = getSystemMetrics();
        const data = systemMetrics.getMetrics();
        value = data?.cpuPercent || 0;
      } else if (metric === 'system.memory') {
        const systemMetrics = getSystemMetrics();
        const data = systemMetrics.getMetrics();
        value = data?.memoryUsedPercent || 0;
      } else if (metric === 'queue.depth') {
        const metricsRegistry = getMetricsRegistry();
        const queueMetric = metricsRegistry.getMetric('queue.depth');
        if (queueMetric) {
          const queueData = queueMetric.getCurrentValue();
          value = queueData?.[metricPath] || 0;
        }
      } else if (metric === 'function.execution_time') {
        const metricsRegistry = getMetricsRegistry();
        const functionMetric = metricsRegistry.getMetric('function.execution_time');
        if (functionMetric) {
          const functionData = functionMetric.getCurrentValue();
          value = functionData?.[metricPath] || 0;
        }
      } else if (metric === 'service.errors') {
        const serviceMetrics = getServiceMetrics();
        const data = serviceMetrics.getMetrics();
        value = data?.[metricPath]?.errors || 0;
      } else if (metric === 'custom') {
        // Custom metric from registry
        const metricsRegistry = getMetricsRegistry();
        const customMetric = metricsRegistry.getMetric(metricPath);
        if (customMetric) {
          value = customMetric.getCurrentValue();
        }
      }

      // Evaluate operator
      switch (operator) {
        case 'gt':
          return value > threshold;
        case 'gte':
          return value >= threshold;
        case 'lt':
          return value < threshold;
        case 'lte':
          return value <= threshold;
        case 'eq':
          return value === threshold;
        case 'ne':
          return value !== threshold;
        default:
          return false;
      }
    } catch (err) {
      console.error(`Error evaluating condition:`, err);
      return false;
    }
  }

  /**
   * Evaluate all alert rules
   */
  async evaluateRules() {
    for (const rule of this.rules) {
      if (!rule.enabled) {
        continue;
      }

      try {
        const conditionMet = await this.evaluateCondition(rule.condition);
        const alertState = this.activeAlerts.get(rule.id);

        if (conditionMet) {
          // Condition is met - trigger alert if not already active
          if (!alertState || !alertState.active) {
            await this.triggerAlert(rule);
          } else {
            // Update existing alert
            alertState.lastTriggered = Date.now();
            alertState.count++;
          }
        } else {
          // Condition not met - clear alert if active
          if (alertState && alertState.active) {
            await this.clearAlert(rule);
          }
        }
      } catch (err) {
        console.error(`Error evaluating rule ${rule.id}:`, err);
      }
    }
  }

  /**
   * Trigger an alert
   */
  async triggerAlert(rule) {
    const alertState = {
      ruleId: rule.id,
      ruleName: rule.name,
      severity: rule.severity,
      active: true,
      triggeredAt: Date.now(),
      lastTriggered: Date.now(),
      count: 1,
      message: this.formatAlertMessage(rule)
    };

    this.activeAlerts.set(rule.id, alertState);

    // Execute action
    await this.executeAction(rule, alertState);

    // Emit event
    this.emit('alert', alertState);

    // Log to audit
    await this.auditLogger.log({
      event: 'alert-triggered',
      metadata: {
        ruleId: rule.id,
        ruleName: rule.name,
        severity: rule.severity,
        message: alertState.message
      },
      success: true
    });
  }

  /**
   * Clear an alert
   */
  async clearAlert(rule) {
    const alertState = this.activeAlerts.get(rule.id);
    if (alertState) {
      alertState.active = false;
      alertState.clearedAt = Date.now();

      // Emit event
      this.emit('alert-cleared', alertState);

      // Log to audit
      await this.auditLogger.log({
        event: 'alert-cleared',
        metadata: {
          ruleId: rule.id,
          ruleName: rule.name,
          duration: Date.now() - alertState.triggeredAt
        },
        success: true
      });
    }
  }

  /**
   * Execute alert action
   */
  async executeAction(rule, alertState) {
    const { action } = rule;

    switch (action.type) {
      case 'log':
        console.log(`[ALERT] ${alertState.message}`);
        break;

      case 'audit':
        await this.auditLogger.log({
          event: 'alert-action',
          metadata: {
            ruleId: rule.id,
            ruleName: rule.name,
            severity: rule.severity,
            message: alertState.message
          },
          success: true
        });
        break;

      case 'notification':
        // Local notification (can be extended with webhooks, email, etc.)
        this.emit('notification', {
          type: 'alert',
          severity: rule.severity,
          title: rule.name,
          message: alertState.message,
          timestamp: new Date().toISOString()
        });
        break;

      default:
        console.warn(`Unknown action type: ${action.type}`);
    }
  }

  /**
   * Format alert message
   */
  formatAlertMessage(rule) {
    const { condition } = rule;
    return `Alert: ${rule.name} - ${condition.metric} ${condition.operator} ${condition.threshold}`;
  }

  /**
   * Start evaluation loop
   */
  startEvaluation(intervalMs = 10000) { // Default: every 10 seconds
    if (this.evaluationInterval) {
      clearInterval(this.evaluationInterval);
    }

    this.evaluationInterval = setInterval(async () => {
      await this.evaluateRules();
    }, intervalMs);

    console.log(`✓ Alert evaluation started (interval: ${intervalMs}ms)`);
  }

  /**
   * Stop evaluation loop
   */
  stopEvaluation() {
    if (this.evaluationInterval) {
      clearInterval(this.evaluationInterval);
      this.evaluationInterval = null;
    }
  }
}

// Singleton instance
let alertEngineInstance = null;

/**
 * Get alert engine instance
 */
export function getAlertEngine() {
  if (!alertEngineInstance) {
    alertEngineInstance = new AlertEngine();
  }
  return alertEngineInstance;
}

