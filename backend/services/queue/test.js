import { test } from 'node:test';
import assert from 'node:assert';
import { start, stop, registerRoutes } from './index.js';
import Fastify from 'fastify';

test('Queue - Start and Stop', async () => {
  const instance = await start();
  assert.strictEqual(instance.status, 'running');
  assert.strictEqual(instance.storage, 'sqlite');
  
  await stop(instance);
  assert.strictEqual(instance.status, 'stopped');
});

test('Queue - API Routes - Enqueue and Dequeue', async () => {
  const fastify = Fastify();
  await start();
  registerRoutes(fastify);
  
  // Enqueue a message
  const enqueueResponse = await fastify.inject({
    method: 'POST',
    url: '/api/queue/test-queue/enqueue',
    payload: { message: 'test message', priority: 1 }
  });
  
  assert.strictEqual(enqueueResponse.statusCode, 200);
  const enqueueData = JSON.parse(enqueueResponse.body);
  assert.strictEqual(enqueueData.queueName, 'test-queue');
  assert.strictEqual(enqueueData.item.message, 'test message');
  
  // Get queue size
  const sizeResponse = await fastify.inject({
    method: 'GET',
    url: '/api/queue/test-queue/size'
  });
  
  assert.strictEqual(sizeResponse.statusCode, 200);
  const sizeData = JSON.parse(sizeResponse.body);
  assert.strictEqual(sizeData.size, 1);
  
  // Peek at the message
  const peekResponse = await fastify.inject({
    method: 'GET',
    url: '/api/queue/test-queue/peek'
  });
  
  assert.strictEqual(peekResponse.statusCode, 200);
  const peekData = JSON.parse(peekResponse.body);
  assert.strictEqual(peekData.item.message, 'test message');
  
  // Dequeue the message
  const dequeueResponse = await fastify.inject({
    method: 'POST',
    url: '/api/queue/test-queue/dequeue'
  });
  
  assert.strictEqual(dequeueResponse.statusCode, 200);
  const dequeueData = JSON.parse(dequeueResponse.body);
  assert.strictEqual(dequeueData.item.message, 'test message');
  
  // Verify queue is empty
  const emptyResponse = await fastify.inject({
    method: 'POST',
    url: '/api/queue/test-queue/dequeue'
  });
  
  assert.strictEqual(emptyResponse.statusCode, 404);
  
  await stop({});
  await fastify.close();
});

