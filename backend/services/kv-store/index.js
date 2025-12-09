import { getStorageManager } from '../../src/core/storage/StorageManager.js';

let storage = null;
let fastifyInstance = null;

/**
 * Register API routes for kv-store service
 */
export function registerRoutes(fastify) {
  fastifyInstance = fastify;
  
  // Get value by key
  fastify.get('/api/kv-store/:key', async (request, reply) => {
    const { key } = request.params;
    
    try {
      if (!storage) {
        // Initialize storage if not already done
        const storageManager = getStorageManager();
        await storageManager.initialize();
        storage = storageManager;
      }
      const value = await storage.get(`kv:${key}`);
      
      if (value === null) {
        return reply.code(404).send({
          error: 'Key not found'
        });
      }
      
      return { key, value };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Set value by key
  fastify.post('/api/kv-store/:key', async (request, reply) => {
    const { key } = request.params;
    const { value } = request.body;
    
    if (value === undefined) {
      return reply.code(400).send({
        error: 'value is required in request body'
      });
    }
    
    try {
      if (!storage) {
        const storageManager = getStorageManager();
        await storageManager.initialize();
        storage = storageManager;
      }
      await storage.put(`kv:${key}`, value);
      return { key, value, message: 'Key-value pair stored successfully' };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Delete key
  fastify.delete('/api/kv-store/:key', async (request, reply) => {
    const { key } = request.params;
    
    try {
      if (!storage) {
        const storageManager = getStorageManager();
        await storageManager.initialize();
        storage = storageManager;
      }
      const deleted = await storage.delete(`kv:${key}`);
      
      if (!deleted) {
        return reply.code(404).send({
          error: 'Key not found'
        });
      }
      
      return { key, message: 'Key deleted successfully' };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // List all keys (with optional prefix)
  fastify.get('/api/kv-store', async (request, reply) => {
    const { prefix = '' } = request.query;
    
    try {
      // For local-file adapter, we need to read directory
      // For sqlite, we'd query the database
      // This is a simplified implementation
      const keys = await listKeys(prefix);
      return { keys, count: keys.length };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
}

/**
 * List keys with optional prefix
 */
async function listKeys(prefix = '') {
  // This is a simplified implementation
  // In a real scenario, we'd need to scan storage
  // For now, we'll return an empty array as storage abstraction
  // doesn't have a list method
  return [];
}

/**
 * Start the kv-store service
 */
export async function start() {
  console.log('🚀 Starting KV Store service...');
  
  // Use the global storage manager
  const storageManager = getStorageManager();
  await storageManager.initialize();
  storage = storageManager;
  
  return {
    startedAt: new Date().toISOString(),
    status: 'running',
    storage: 'StorageManager'
  };
}

/**
 * Stop the kv-store service
 */
export async function stop(instance) {
  console.log('🛑 Stopping KV Store service...');
  
  if (storage && storage.adapter && storage.adapter.close) {
    storage.adapter.close();
  }
  
  storage = null;
  fastifyInstance = null;
  
  if (instance) {
    instance.status = 'stopped';
    instance.stoppedAt = new Date().toISOString();
  }
  
  console.log('✓ KV Store service stopped');
}

