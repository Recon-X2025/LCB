/**
 * Billing Meter - Tracks resource usage events
 */

import { EventEmitter } from 'events';

export class BillingMeter extends EventEmitter {
  constructor() {
    super();
    this.metrics = {
      compute: {
        functionExecutions: 0,
        totalExecutionTime: 0, // milliseconds
        functionCalls: new Map() // functionId -> { count, totalTime }
      },
      storage: {
        kvOperations: 0,
        kvReads: 0,
        kvWrites: 0,
        totalBytesRead: 0,
        totalBytesWritten: 0
      },
      queue: {
        pushOperations: 0,
        popOperations: 0,
        totalMessages: 0
      },
      containers: {
        containerHours: 0, // Total container runtime in hours
        containerStarts: 0,
        activeContainers: new Map() // containerId -> { startTime, tenant }
      },
      events: {
        eventsEmitted: 0,
        eventsByType: new Map() // eventType -> count
      },
      plugins: {
        pluginUsage: new Map() // pluginId -> { executionTime, calls }
      }
    };
  }

  /**
   * Record function execution
   * @param {string} functionId - Function ID
   * @param {number} executionTime - Execution time in milliseconds
   * @param {string} tenant - Tenant identifier
   */
  recordFunctionExecution(functionId, executionTime, tenant = 'default') {
    this.metrics.compute.functionExecutions++;
    this.metrics.compute.totalExecutionTime += executionTime;

    if (!this.metrics.compute.functionCalls.has(functionId)) {
      this.metrics.compute.functionCalls.set(functionId, {
        count: 0,
        totalTime: 0,
        tenant
      });
    }

    const funcMetrics = this.metrics.compute.functionCalls.get(functionId);
    funcMetrics.count++;
    funcMetrics.totalTime += executionTime;

    this.emit('usage', {
      type: 'function',
      resource: functionId,
      amount: executionTime,
      unit: 'ms',
      tenant
    });
  }

  /**
   * Record KV operation
   * @param {string} operation - Operation type (read, write, delete)
   * @param {number} bytes - Bytes read/written
   * @param {string} tenant - Tenant identifier
   */
  recordKVOperation(operation, bytes = 0, tenant = 'default') {
    this.metrics.storage.kvOperations++;

    if (operation === 'read' || operation === 'get') {
      this.metrics.storage.kvReads++;
      this.metrics.storage.totalBytesRead += bytes;
    } else if (operation === 'write' || operation === 'put' || operation === 'set') {
      this.metrics.storage.kvWrites++;
      this.metrics.storage.totalBytesWritten += bytes;
    }

    this.emit('usage', {
      type: 'kv',
      operation,
      amount: bytes,
      unit: 'bytes',
      tenant
    });
  }

  /**
   * Record queue operation
   * @param {string} operation - Operation type (push, pop)
   * @param {number} messageCount - Number of messages
   * @param {string} tenant - Tenant identifier
   */
  recordQueueOperation(operation, messageCount = 1, tenant = 'default') {
    if (operation === 'push' || operation === 'enqueue') {
      this.metrics.queue.pushOperations++;
      this.metrics.queue.totalMessages += messageCount;
    } else if (operation === 'pop' || operation === 'dequeue') {
      this.metrics.queue.popOperations++;
    }

    this.emit('usage', {
      type: 'queue',
      operation,
      amount: messageCount,
      unit: 'messages',
      tenant
    });
  }

  /**
   * Record container start
   * @param {string} containerId - Container ID
   * @param {string} tenant - Tenant identifier
   */
  recordContainerStart(containerId, tenant = 'default') {
    this.metrics.containers.containerStarts++;
    this.metrics.containers.activeContainers.set(containerId, {
      startTime: Date.now(),
      tenant
    });

    this.emit('usage', {
      type: 'container',
      operation: 'start',
      resource: containerId,
      tenant
    });
  }

  /**
   * Record container stop
   * @param {string} containerId - Container ID
   * @param {string} tenant - Tenant identifier
   */
  recordContainerStop(containerId, tenant = 'default') {
    const containerInfo = this.metrics.containers.activeContainers.get(containerId);
    if (containerInfo) {
      const runtimeMs = Date.now() - containerInfo.startTime;
      const runtimeHours = runtimeMs / (1000 * 60 * 60);
      this.metrics.containers.containerHours += runtimeHours;
      this.metrics.containers.activeContainers.delete(containerId);

      this.emit('usage', {
        type: 'container',
        operation: 'stop',
        resource: containerId,
        amount: runtimeHours,
        unit: 'hours',
        tenant
      });
    }
  }

  /**
   * Record event emission
   * @param {string} eventType - Event type
   * @param {string} tenant - Tenant identifier
   */
  recordEventEmission(eventType, tenant = 'default') {
    this.metrics.events.eventsEmitted++;

    if (!this.metrics.events.eventsByType.has(eventType)) {
      this.metrics.events.eventsByType.set(eventType, 0);
    }
    this.metrics.events.eventsByType.set(
      eventType,
      this.metrics.events.eventsByType.get(eventType) + 1
    );

    this.emit('usage', {
      type: 'event',
      eventType,
      amount: 1,
      unit: 'events',
      tenant
    });
  }

  /**
   * Record plugin usage
   * @param {string} pluginId - Plugin ID
   * @param {number} executionTime - Execution time in milliseconds
   * @param {string} tenant - Tenant identifier
   */
  recordPluginUsage(pluginId, executionTime, tenant = 'default') {
    if (!this.metrics.plugins.pluginUsage.has(pluginId)) {
      this.metrics.plugins.pluginUsage.set(pluginId, {
        executionTime: 0,
        calls: 0,
        tenant
      });
    }

    const pluginMetrics = this.metrics.plugins.pluginUsage.get(pluginId);
    pluginMetrics.executionTime += executionTime;
    pluginMetrics.calls++;

    this.emit('usage', {
      type: 'plugin',
      resource: pluginId,
      amount: executionTime,
      unit: 'ms',
      tenant
    });
  }

  /**
   * Get current metrics
   * @returns {object} - Current metrics snapshot
   */
  getMetrics() {
    return {
      compute: {
        functionExecutions: this.metrics.compute.functionExecutions,
        totalExecutionTime: this.metrics.compute.totalExecutionTime,
        averageExecutionTime: this.metrics.compute.functionExecutions > 0
          ? this.metrics.compute.totalExecutionTime / this.metrics.compute.functionExecutions
          : 0,
        functionCalls: Object.fromEntries(
          Array.from(this.metrics.compute.functionCalls.entries()).map(([id, data]) => [
            id,
            {
              count: data.count,
              totalTime: data.totalTime,
              averageTime: data.count > 0 ? data.totalTime / data.count : 0,
              tenant: data.tenant
            }
          ])
        )
      },
      storage: {
        kvOperations: this.metrics.storage.kvOperations,
        kvReads: this.metrics.storage.kvReads,
        kvWrites: this.metrics.storage.kvWrites,
        totalBytesRead: this.metrics.storage.totalBytesRead,
        totalBytesWritten: this.metrics.storage.totalBytesWritten,
        totalBytes: this.metrics.storage.totalBytesRead + this.metrics.storage.totalBytesWritten
      },
      queue: {
        pushOperations: this.metrics.queue.pushOperations,
        popOperations: this.metrics.queue.popOperations,
        totalMessages: this.metrics.queue.totalMessages
      },
      containers: {
        containerHours: this.metrics.containers.containerHours,
        containerStarts: this.metrics.containers.containerStarts,
        activeContainers: this.metrics.containers.activeContainers.size
      },
      events: {
        eventsEmitted: this.metrics.events.eventsEmitted,
        eventsByType: Object.fromEntries(this.metrics.events.eventsByType.entries())
      },
      plugins: {
        pluginUsage: Object.fromEntries(
          Array.from(this.metrics.plugins.pluginUsage.entries()).map(([id, data]) => [
            id,
            {
              executionTime: data.executionTime,
              calls: data.calls,
              averageTime: data.calls > 0 ? data.executionTime / data.calls : 0,
              tenant: data.tenant
            }
          ])
        )
      }
    };
  }

  /**
   * Reset metrics (for testing or periodic reset)
   */
  reset() {
    this.metrics = {
      compute: {
        functionExecutions: 0,
        totalExecutionTime: 0,
        functionCalls: new Map()
      },
      storage: {
        kvOperations: 0,
        kvReads: 0,
        kvWrites: 0,
        totalBytesRead: 0,
        totalBytesWritten: 0
      },
      queue: {
        pushOperations: 0,
        popOperations: 0,
        totalMessages: 0
      },
      containers: {
        containerHours: 0,
        containerStarts: 0,
        activeContainers: new Map()
      },
      events: {
        eventsEmitted: 0,
        eventsByType: new Map()
      },
      plugins: {
        pluginUsage: new Map()
      }
    };
  }
}

// Singleton instance
let meterInstance = null;

/**
 * Get the global billing meter instance
 * @returns {BillingMeter}
 */
export function getBillingMeter() {
  if (!meterInstance) {
    meterInstance = new BillingMeter();
  }
  return meterInstance;
}

