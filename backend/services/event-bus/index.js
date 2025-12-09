import { createStorage } from '../../src/core/storage.js';
import { EventEmitter } from 'events';

let storage = null;
let eventEmitter = null;
let fastifyInstance = null;

/**
 * Register API routes for event-bus service
 */
export function registerRoutes(fastify) {
  fastifyInstance = fastify;
  
  // Publish an event
  fastify.post('/api/event-bus/:topic/publish', async (request, reply) => {
    const { topic } = request.params;
    const { event, data } = request.body;
    
    if (!event) {
      return reply.code(400).send({
        error: 'event is required in request body'
      });
    }
    
    try {
      // Initialize storage if not already initialized
      if (!storage) {
        try {
          storage = createStorage('sqlite', {
            dbPath: './data/event-bus.db'
          });
        } catch (err) {
          storage = createStorage('local-file', {
            basePath: './data/event-bus'
          });
        }
      }
      
      const eventData = {
        topic,
        event,
        data: data || {},
        timestamp: new Date().toISOString(),
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      };
      
      // Emit event to subscribers
      if (eventEmitter) {
        eventEmitter.emit(topic, eventData);
      }
      
      // Store event history
      const historyKey = `event-history:${topic}`;
      const history = await storage.get(historyKey) || [];
      history.push(eventData);
      // Keep only last 1000 events per topic
      if (history.length > 1000) {
        history.shift();
      }
      await storage.set(historyKey, history);
      
      return {
        topic,
        event: eventData,
        message: 'Event published successfully'
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Subscribe to events (WebSocket or SSE would be better, but using polling for now)
  fastify.get('/api/event-bus/:topic/subscribe', async (request, reply) => {
    const { topic } = request.params;
    const { since } = request.query;
    
    try {
      // Initialize storage if not already initialized
      if (!storage) {
        storage = createStorage('sqlite', {
          dbPath: './data/event-bus.db'
        });
      }
      
      // Return recent events since timestamp
      const historyKey = `event-history:${topic}`;
      const history = await storage.get(historyKey) || [];
      
      let events = history;
      if (since) {
        events = history.filter(e => new Date(e.timestamp) > new Date(since));
      }
      
      return {
        topic,
        events,
        count: events.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get event history for a topic
  fastify.get('/api/event-bus/:topic/history', async (request, reply) => {
    const { topic } = request.params;
    const { limit = 100 } = request.query;
    
    try {
      // Initialize storage if not already initialized
      if (!storage) {
        storage = createStorage('sqlite', {
          dbPath: './data/event-bus.db'
        });
      }
      
      const historyKey = `event-history:${topic}`;
      const history = await storage.get(historyKey) || [];
      
      const limitedHistory = history.slice(-parseInt(limit));
      
      return {
        topic,
        events: limitedHistory,
        count: limitedHistory.length,
        total: history.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // List all topics
  fastify.get('/api/event-bus', async (request, reply) => {
    try {
      // Simplified - would scan storage in production
      return { topics: [], message: 'Topic listing not fully implemented' };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
}

/**
 * Start the event-bus service
 */
export async function start() {
  console.log('🚀 Starting Event Bus service...');
  
  // Try SQLite first, will auto-fallback to local-file if it fails
  storage = createStorage('sqlite', {
    dbPath: './data/event-bus.db'
  });
  
  eventEmitter = new EventEmitter();
  
  return {
    startedAt: new Date().toISOString(),
    status: 'running',
    storage: storage?.adapter?.constructor?.name || 'local-file',
    eventEmitter: true
  };
}

/**
 * Stop the event-bus service
 */
export async function stop(instance) {
  console.log('🛑 Stopping Event Bus service...');
  
  if (eventEmitter) {
    eventEmitter.removeAllListeners();
    eventEmitter = null;
  }
  
  if (storage && storage.adapter && storage.adapter.close) {
    storage.adapter.close();
  }
  
  storage = null;
  fastifyInstance = null;
  
  if (instance) {
    instance.status = 'stopped';
    instance.stoppedAt = new Date().toISOString();
  }
  
  console.log('✓ Event Bus service stopped');
}

