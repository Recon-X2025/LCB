import { readdir, readFile, stat } from 'fs/promises';
import { join, dirname, extname } from 'path';
import { fileURLToPath } from 'url';
import { VM } from 'vm2';
import { createStorage } from './storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const functionsPath = join(__dirname, '../../functions');
const functionLogs = [];
const functionRegistry = new Map();
let serviceRegistry = null;

/**
 * Load all functions from the functions directory
 */
export async function loadFunctions() {
  try {
    const entries = await readdir(functionsPath, { withFileTypes: true });
    
    for (const entry of entries) {
      if (entry.isFile() && extname(entry.name) === '.js') {
        const functionPath = join(functionsPath, entry.name);
        const functionName = entry.name.replace('.js', '');
        
        try {
          const code = await readFile(functionPath, 'utf-8');
          
          functionRegistry.set(functionName, {
            name: functionName,
            path: functionPath,
            code,
            loadedAt: new Date().toISOString()
          });
          
          console.log(`✓ Loaded function: ${functionName}`);
        } catch (err) {
          console.warn(`⚠ Failed to load function ${functionName}: ${err.message}`);
        }
      }
    }
    
    return Array.from(functionRegistry.values());
  } catch (err) {
    console.error('Error loading functions:', err);
    return [];
  }
}

/**
 * Get all functions
 */
export function getAllFunctions() {
  return Array.from(functionRegistry.values()).map(func => ({
    name: func.name,
    loadedAt: func.loadedAt
  }));
}

/**
 * Get function by name
 */
export function getFunction(name) {
  return functionRegistry.get(name);
}

/**
 * Set service registry (called from main server)
 */
export function setServiceRegistry(registry) {
  serviceRegistry = registry;
}

/**
 * Create execution context for functions
 */
async function createContext(storage, logs, tenant = 'default') {
  // Get service instances
  const queueService = serviceRegistry?.get('queue');
  const eventBusService = serviceRegistry?.get('event-bus');
  
  // Inject secrets via ephemeral tokens (never written to disk)
  let secretsContext = {};
  try {
    const { getEphemeralTokenManager } = await import('../secrets/EphemeralTokenManager.js');
    const tokenManager = getEphemeralTokenManager();
    await tokenManager.initialize();
    const secretsInjection = await tokenManager.injectSecrets(null, tenant, 300); // 5 min TTL
    
    // Create read-only secrets accessor
    secretsContext = Object.keys(secretsInjection.secrets).reduce((acc, key) => {
      acc[key] = {
        // Lazy getter - resolves token on access, never stores value
        getValue: secretsInjection.secrets[key].getValue
      };
      return acc;
    }, {});
  } catch (err) {
    console.warn('Failed to inject secrets into function context:', err.message);
  }
  
  return {
    storage: {
      get: async (key) => {
        const value = await storage.get(`func:${key}`);
        logs.push({ type: 'info', message: `storage.get(${key})`, timestamp: new Date() });
        return value;
      },
      set: async (key, value) => {
        await storage.set(`func:${key}`, value);
        logs.push({ type: 'info', message: `storage.set(${key})`, timestamp: new Date() });
      },
      delete: async (key) => {
        const result = await storage.delete(`func:${key}`);
        logs.push({ type: 'info', message: `storage.delete(${key})`, timestamp: new Date() });
        return result;
      }
    },
    secrets: secretsContext, // Read-only secrets access
    queue: {
      enqueue: async (queueName, message, priority = 0) => {
        if (!queueService || queueService.status !== 'running') {
          throw new Error('Queue service is not running');
        }
        // Use the queue service's storage directly
        const queueStorage = queueService.instance?.storage || createStorage('sqlite', { dbPath: './data/queue.db' });
        const queueKey = `queue:${queueName}`;
        const queue = await queueStorage.get(queueKey) || [];
        
        const queueItem = {
          id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          message,
          priority,
          timestamp: new Date().toISOString()
        };
        
        queue.push(queueItem);
        queue.sort((a, b) => {
          if (b.priority !== a.priority) return b.priority - a.priority;
          return new Date(a.timestamp) - new Date(b.timestamp);
        });
        
        await queueStorage.set(queueKey, queue);
        logs.push({ type: 'info', message: `queue.enqueue(${queueName})`, timestamp: new Date() });
        return queueItem;
      },
      dequeue: async (queueName) => {
        if (!queueService || queueService.status !== 'running') {
          throw new Error('Queue service is not running');
        }
        const queueStorage = queueService.instance?.storage || createStorage('sqlite', { dbPath: './data/queue.db' });
        const queueKey = `queue:${queueName}`;
        const queue = await queueStorage.get(queueKey) || [];
        
        if (queue.length === 0) {
          return null;
        }
        
        const item = queue.shift();
        await queueStorage.set(queueKey, queue);
        logs.push({ type: 'info', message: `queue.dequeue(${queueName})`, timestamp: new Date() });
        return item;
      }
    },
    eventBus: {
      publish: async (topic, event, data = {}) => {
        if (!eventBusService || eventBusService.status !== 'running') {
          throw new Error('Event Bus service is not running');
        }
        const eventBusStorage = eventBusService.instance?.storage || createStorage('sqlite', { dbPath: './data/event-bus.db' });
        const eventData = {
          topic,
          event,
          data: data || {},
          timestamp: new Date().toISOString(),
          id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
        };
        
        // Emit to event emitter if available
        if (eventBusService.instance?.eventEmitter) {
          eventBusService.instance.eventEmitter.emit(topic, eventData);
        }
        
        // Store in history
        const historyKey = `event-history:${topic}`;
        const history = await eventBusStorage.get(historyKey) || [];
        history.push(eventData);
        if (history.length > 1000) history.shift();
        await eventBusStorage.set(historyKey, history);
        
        logs.push({ type: 'info', message: `eventBus.publish(${topic}, ${event})`, timestamp: new Date() });
        return eventData;
      }
    },
    logs: {
      info: (message) => {
        logs.push({ type: 'info', message, timestamp: new Date() });
      },
      error: (message) => {
        logs.push({ type: 'error', message, timestamp: new Date() });
      }
    }
  };
}

/**
 * Execute a function with VM2 sandbox
 */
export async function executeFunction(functionName, params = {}, tenant = 'default') {
  const func = functionRegistry.get(functionName);
  
  if (!func) {
    throw new Error(`Function ${functionName} not found`);
  }
  
  const executionLogs = [];
  const startTime = Date.now();
  
  // Initialize storage, queue, and eventBus adapters
  const storage = createStorage('sqlite', { dbPath: './data/functions-storage.db' });
  
  // Create context (with secrets injection)
  const context = await createContext(storage, executionLogs, tenant);
  
  // Wrap function code to make it executable
  // The function code should use params and context from the sandbox
  const wrappedCode = `
    (async function() {
      ${func.code}
    })();
  `;
  
  let result = null;
  let error = null;
  
  try {
    // Create VM2 sandbox with params and context
    const vm = new VM({
      timeout: 10000, // 10 second timeout
      sandbox: {
        params,
        context,
        console: {
          log: (...args) => {
            executionLogs.push({ type: 'info', message: args.join(' '), timestamp: new Date() });
          },
          error: (...args) => {
            executionLogs.push({ type: 'error', message: args.join(' '), timestamp: new Date() });
          }
        }
      }
    });
    
    // Execute function - VM2.run executes the code and returns the result
    result = await vm.run(wrappedCode);
    
  } catch (err) {
    error = {
      message: err.message,
      stack: err.stack
    };
    executionLogs.push({ type: 'error', message: err.message, timestamp: new Date() });
  } finally {
    if (storage && storage.adapter && storage.adapter.close) {
      storage.adapter.close();
    }
  }
  
  const executionTime = Date.now() - startTime;
  
  // Store execution log
  const logEntry = {
    functionName,
    params,
    result: error ? null : result,
    error,
    logs: executionLogs,
    executionTime,
    timestamp: new Date().toISOString()
  };
  
  functionLogs.push(logEntry);
  
  // Keep only last 1000 executions
  if (functionLogs.length > 1000) {
    functionLogs.shift();
  }
  
  return {
    functionName,
    result: error ? null : result,
    error,
    logs: executionLogs,
    executionTime
  };
}

/**
 * Get function execution logs
 */
export function getFunctionLogs(functionName = null, limit = 100) {
  let logs = functionLogs;
  
  if (functionName) {
    logs = logs.filter(log => log.functionName === functionName);
  }
  
  return logs.slice(-limit).reverse();
}

