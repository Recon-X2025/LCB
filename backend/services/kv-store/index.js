import { getStorageManager } from '../../src/core/storage/StorageManager.js';
import { authMiddleware, requirePermission } from '../../src/auth/AuthMiddleware.js';

let storage = null;
let fastifyInstance = null;

/**
 * Register API routes for kv-store service
 */
export function registerRoutes(fastify) {
  fastifyInstance = fastify;
  
  // Get value by key
  fastify.get('/api/kv-store/:key', { preHandler: [authMiddleware, requirePermission('kv-store', 'get')] }, async (request, reply) => {
    const { key } = request.params;
    
    try {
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
  fastify.post('/api/kv-store/:key', { preHandler: [authMiddleware, requirePermission('kv-store', 'create')] }, async (request, reply) => {
    const { key } = request.params;
    const { value } = request.body;
    
    if (value === undefined) {
      return reply.code(400).send({
        error: 'value is required in request body'
      });
    }
    
    try {
      await storage.set(`kv:${key}`, value);
      return { key, value, message: 'Key-value pair stored successfully' };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Delete key
  fastify.delete('/api/kv-store/:key', { preHandler: [authMiddleware, requirePermission('kv-store', 'delete')] }, async (request, reply) => {
    const { key } = request.params;
    
    try {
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
  fastify.get('/api/kv-store', { preHandler: [authMiddleware, requirePermission('kv-store', 'list')] }, async (request, reply) => {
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
  const keys = await storage.list(`kv:${prefix}`);
  return keys.map((key) => key.slice(3));
}

/**
 * Start the kv-store service
 */
export async function start() {
  console.log('🚀 Starting KV Store service...');
  
  // Initialize storage with sqlite adapter for better performance
  const storageManager = getStorageManager();
  storage = {
    get: storageManager.get.bind(storageManager),
    set: storageManager.put.bind(storageManager),
    delete: storageManager.delete.bind(storageManager),
    list: storageManager.list.bind(storageManager)
  };
  
  return {
    startedAt: new Date().toISOString(),
    status: 'running',
    storage: 'shared StorageManager'
  };
}

/**
 * Stop the kv-store service
 */
export async function stop(instance) {
  console.log('🛑 Stopping KV Store service...');
  
  storage = null;
  fastifyInstance = null;
  
  if (instance) {
    instance.status = 'stopped';
    instance.stoppedAt = new Date().toISOString();
  }
  
  console.log('✓ KV Store service stopped');
}

