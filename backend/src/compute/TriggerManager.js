import { EventEmitter } from 'events';
import cron from 'node-cron';
import { getStorageManager } from '../core/storage/StorageManager.js';

/**
 * Trigger Manager - Manages function triggers
 */
export class TriggerManager extends EventEmitter {
  constructor(functionRuntime) {
    super();
    this.runtime = functionRuntime;
    this.httpTriggers = new Map(); // path -> functionId
    this.queueTriggers = new Map(); // queueName -> functionId
    this.cronTriggers = new Map(); // cronId -> { functionId, schedule, task }
    this.kvWatchTriggers = new Map(); // keyPattern -> functionId
    this.kvWatchInterval = null;
  }

  /**
   * Register HTTP trigger
   */
  registerHTTPTrigger(functionId, path, method = 'POST') {
    const triggerKey = `${method}:${path}`;
    this.httpTriggers.set(triggerKey, { functionId, path, method });
    this.emit('trigger-registered', { type: 'http', functionId, path, method });
  }

  /**
   * Register Queue trigger
   */
  registerQueueTrigger(functionId, queueName) {
    this.queueTriggers.set(queueName, functionId);
    this.emit('trigger-registered', { type: 'queue', functionId, queueName });
  }

  /**
   * Register Cron trigger
   */
  registerCronTrigger(functionId, schedule) {
    if (!cron.validate(schedule)) {
      throw new Error(`Invalid cron schedule: ${schedule}`);
    }

    const task = cron.schedule(schedule, async () => {
      try {
        await this.runtime.executeFunction(functionId, { trigger: 'cron' });
      } catch (err) {
        console.error(`Cron trigger error for ${functionId}:`, err);
      }
    });

    const cronId = `cron-${functionId}-${Date.now()}`;
    this.cronTriggers.set(cronId, { functionId, schedule, task });
    task.start();

    this.emit('trigger-registered', { type: 'cron', functionId, schedule });
    return cronId;
  }

  /**
   * Register KV Watch trigger
   */
  registerKVWatchTrigger(functionId, keyPattern) {
    this.kvWatchTriggers.set(keyPattern, functionId);
    this.emit('trigger-registered', { type: 'kv-watch', functionId, keyPattern });

    // Start KV watch polling if not already started
    if (!this.kvWatchInterval) {
      this.startKVWatch();
    }
  }

  /**
   * Start KV watch polling
   */
  startKVWatch() {
    if (this.kvWatchInterval) {
      return;
    }

    const watchedKeys = new Map(); // keyPattern -> lastValue

    this.kvWatchInterval = setInterval(async () => {
      try {
        const storageManager = getStorageManager();
        
        for (const [keyPattern, functionId] of this.kvWatchTriggers.entries()) {
          // Simple pattern matching (supports * wildcard)
          const pattern = keyPattern.replace(/\*/g, '.*');
          const regex = new RegExp(`^${pattern}$`);

          // Get all keys and check for matches
          const allKeys = await storageManager.list();
          
          for (const key of allKeys) {
            if (regex.test(key)) {
              const currentValue = await storageManager.get(key);
              const lastValue = watchedKeys.get(key);

              // Check if value changed
              if (JSON.stringify(currentValue) !== JSON.stringify(lastValue)) {
                watchedKeys.set(key, currentValue);
                
                // Trigger function
                try {
                  await this.runtime.executeFunction(functionId, {
                    trigger: 'kv-watch',
                    key,
                    oldValue: lastValue,
                    newValue: currentValue
                  });
                } catch (err) {
                  console.error(`KV watch trigger error for ${functionId}:`, err);
                }
              }
            }
          }
        }
      } catch (err) {
        console.error('KV watch error:', err);
      }
    }, 5000); // Poll every 5 seconds
  }

  /**
   * Handle HTTP request
   */
  async handleHTTPRequest(path, method, body, context = {}) {
    const triggerKey = `${method}:${path}`;
    const trigger = this.httpTriggers.get(triggerKey);

    if (!trigger) {
      return null;
    }

    try {
      const executionContext = {
        tenant: context.tenant || 'default',
        ...context
      };
      
      const result = await this.runtime.executeFunction(trigger.functionId, {
        trigger: 'http',
        method,
        path,
        body
      }, executionContext);
      return result;
    } catch (err) {
      throw err;
    }
  }

  /**
   * Handle queue message
   */
  async handleQueueMessage(queueName, message, context = {}) {
    const functionId = this.queueTriggers.get(queueName);

    if (!functionId) {
      return null;
    }

    try {
      const executionContext = {
        tenant: context.tenant || 'default',
        ...context
      };
      
      await this.runtime.executeFunction(functionId, {
        trigger: 'queue',
        queueName,
        message
      }, executionContext);
    } catch (err) {
      console.error(`Queue trigger error for ${functionId}:`, err);
    }
  }

  /**
   * Unregister trigger
   */
  unregisterTrigger(type, identifier) {
    switch (type) {
      case 'http':
        this.httpTriggers.delete(identifier);
        break;
      case 'queue':
        this.queueTriggers.delete(identifier);
        break;
      case 'cron':
        const cronTrigger = this.cronTriggers.get(identifier);
        if (cronTrigger) {
          cronTrigger.task.stop();
          this.cronTriggers.delete(identifier);
        }
        break;
      case 'kv-watch':
        this.kvWatchTriggers.delete(identifier);
        break;
    }
  }

  /**
   * Get all triggers
   */
  getAllTriggers() {
    return {
      http: Array.from(this.httpTriggers.entries()).map(([key, value]) => ({
        ...value,
        triggerKey: key
      })),
      queue: Array.from(this.queueTriggers.entries()).map(([queueName, functionId]) => ({
        functionId,
        queueName
      })),
      cron: Array.from(this.cronTriggers.entries()).map(([cronId, trigger]) => ({
        cronId,
        functionId: trigger.functionId,
        schedule: trigger.schedule
      })),
      kvWatch: Array.from(this.kvWatchTriggers.entries()).map(([keyPattern, functionId]) => ({
        functionId,
        keyPattern
      }))
    };
  }
}

