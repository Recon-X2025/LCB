import { test } from 'node:test';
import assert from 'node:assert';
import { start, stop, registerRoutes } from './index.js';
import Fastify from 'fastify';

test('Event Bus - Start and Stop', async () => {
  const instance = await start();
  assert.strictEqual(instance.status, 'running');
  assert.strictEqual(instance.storage, 'sqlite');
  assert.strictEqual(instance.eventEmitter, true);
  
  await stop(instance);
  assert.strictEqual(instance.status, 'stopped');
});

test('Event Bus - API Routes - Publish and Subscribe', async () => {
  const fastify = Fastify();
  await start();
  registerRoutes(fastify);
  
  // Publish an event
  const publishResponse = await fastify.inject({
    method: 'POST',
    url: '/api/event-bus/test-topic/publish',
    payload: {
      event: 'test-event',
      data: { message: 'Hello' }
    }
  });
  
  assert.strictEqual(publishResponse.statusCode, 200);
  const publishData = JSON.parse(publishResponse.body);
  assert.strictEqual(publishData.topic, 'test-topic');
  assert.strictEqual(publishData.event.event, 'test-event');
  
  // Get event history
  const historyResponse = await fastify.inject({
    method: 'GET',
    url: '/api/event-bus/test-topic/history',
    query: { limit: 10 }
  });
  
  assert.strictEqual(historyResponse.statusCode, 200);
  const historyData = JSON.parse(historyResponse.body);
  assert.strictEqual(historyData.topic, 'test-topic');
  assert.ok(historyData.events.length > 0);
  assert.strictEqual(historyData.events[0].event, 'test-event');
  
  // Subscribe to events
  const subscribeResponse = await fastify.inject({
    method: 'GET',
    url: '/api/event-bus/test-topic/subscribe'
  });
  
  assert.strictEqual(subscribeResponse.statusCode, 200);
  const subscribeData = JSON.parse(subscribeResponse.body);
  assert.strictEqual(subscribeData.topic, 'test-topic');
  assert.ok(subscribeData.events.length > 0);
  
  await stop({});
  await fastify.close();
});

