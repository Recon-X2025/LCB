import { createStorage } from '../../src/core/storage.js';

let storage = null;
let fastifyInstance = null;

/**
 * Register API routes for queue service
 */
export function registerRoutes(fastify) {
  fastifyInstance = fastify;
  
  // Enqueue a message
  fastify.post('/api/queue/:queueName/enqueue', async (request, reply) => {
    const { queueName } = request.params;
    const { message, priority = 0 } = request.body;
    
    if (message === undefined) {
      return reply.code(400).send({
        error: 'message is required in request body'
      });
    }
    
    try {
      const queueKey = `queue:${queueName}`;
      const queue = await storage.get(queueKey) || [];
      
      const queueItem = {
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        message,
        priority,
        timestamp: new Date().toISOString()
      };
      
      queue.push(queueItem);
      // Sort by priority (higher first), then by timestamp
      queue.sort((a, b) => {
        if (b.priority !== a.priority) {
          return b.priority - a.priority;
        }
        return new Date(a.timestamp) - new Date(b.timestamp);
      });
      
      await storage.set(queueKey, queue);
      
      return {
        queueName,
        item: queueItem,
        message: 'Message enqueued successfully'
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Dequeue a message
  fastify.post('/api/queue/:queueName/dequeue', async (request, reply) => {
    const { queueName } = request.params;
    
    try {
      const queueKey = `queue:${queueName}`;
      const queue = await storage.get(queueKey) || [];
      
      if (queue.length === 0) {
        return reply.code(404).send({
          error: 'Queue is empty'
        });
      }
      
      const item = queue.shift();
      await storage.set(queueKey, queue);
      
      return {
        queueName,
        item,
        message: 'Message dequeued successfully'
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Peek at the next message without removing it
  fastify.get('/api/queue/:queueName/peek', async (request, reply) => {
    const { queueName } = request.params;
    
    try {
      const queueKey = `queue:${queueName}`;
      const queue = await storage.get(queueKey) || [];
      
      if (queue.length === 0) {
        return reply.code(404).send({
          error: 'Queue is empty'
        });
      }
      
      return {
        queueName,
        item: queue[0],
        size: queue.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get queue size
  fastify.get('/api/queue/:queueName/size', async (request, reply) => {
    const { queueName } = request.params;
    
    try {
      const queueKey = `queue:${queueName}`;
      const queue = await storage.get(queueKey) || [];
      
      return {
        queueName,
        size: queue.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // List all queues
  fastify.get('/api/queue', async (request, reply) => {
    try {
      // Simplified - in production would scan storage
      return { queues: [], message: 'Queue listing not fully implemented' };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Create queue (explicit creation endpoint for CLI)
  fastify.post('/api/queue/:queueName', async (request, reply) => {
    const { queueName } = request.params;
    
    try {
      const queueKey = `queue:${queueName}`;
      const existing = await storage.get(queueKey);
      
      if (existing) {
        return {
          queueName,
          message: 'Queue already exists',
          size: existing.length || 0
        };
      }
      
      // Initialize empty queue
      await storage.set(queueKey, []);
      
      return {
        queueName,
        message: 'Queue created successfully',
        size: 0
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Send message (alias for enqueue)
  fastify.post('/api/queue/:queueName/send', async (request, reply) => {
    const { queueName } = request.params;
    const { message } = request.body;
    
    if (message === undefined) {
      return reply.code(400).send({
        error: 'message is required in request body'
      });
    }
    
    try {
      const queueKey = `queue:${queueName}`;
      const queue = await storage.get(queueKey) || [];
      
      const queueItem = {
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        message,
        priority: 0,
        timestamp: new Date().toISOString()
      };
      
      queue.push(queueItem);
      queue.sort((a, b) => {
        if (b.priority !== a.priority) {
          return b.priority - a.priority;
        }
        return new Date(a.timestamp) - new Date(b.timestamp);
      });
      
      await storage.set(queueKey, queue);
      
      return {
        queueName,
        item: queueItem,
        message: 'Message sent successfully'
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Receive message (alias for dequeue)
  fastify.post('/api/queue/:queueName/receive', async (request, reply) => {
    const { queueName } = request.params;
    const { wait } = request.body || {};
    
    try {
      const queueKey = `queue:${queueName}`;
      let queue = await storage.get(queueKey) || [];
      
      if (queue.length === 0) {
        if (wait) {
          // Simple polling - in production would use better mechanism
          return reply.code(204).send(); // No content, but not an error
        }
        return reply.code(404).send({
          error: 'Queue is empty'
        });
      }
      
      const item = queue.shift();
      await storage.set(queueKey, queue);
      
      return {
        queueName,
        message: item.message || item,
        item
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
}

/**
 * Start the queue service
 */
export async function start() {
  console.log('🚀 Starting Queue service...');
  
  storage = createStorage('sqlite', {
    dbPath: './data/queue.db'
  });
  
  return {
    startedAt: new Date().toISOString(),
    status: 'running',
    storage: 'sqlite'
  };
}

/**
 * Stop the queue service
 */
export async function stop(instance) {
  console.log('🛑 Stopping Queue service...');
  
  if (storage && storage.adapter && storage.adapter.close) {
    storage.adapter.close();
  }
  
  storage = null;
  fastifyInstance = null;
  
  if (instance) {
    instance.status = 'stopped';
    instance.stoppedAt = new Date().toISOString();
  }
  
  console.log('✓ Queue service stopped');
}

