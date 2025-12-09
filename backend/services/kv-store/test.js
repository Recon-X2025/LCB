import { test } from 'node:test';
import assert from 'node:assert';
import { createStorage } from '../../src/core/storage.js';
import { start, stop, registerRoutes } from './index.js';
import Fastify from 'fastify';

test('KV Store - Start and Stop', async () => {
  const instance = await start();
  assert.strictEqual(instance.status, 'running');
  assert.strictEqual(instance.storage, 'sqlite');
  
  await stop(instance);
  assert.strictEqual(instance.status, 'stopped');
});

test('KV Store - API Routes - Set and Get', async () => {
  const fastify = Fastify();
  await start();
  registerRoutes(fastify);
  
  // Set a value
  const setResponse = await fastify.inject({
    method: 'POST',
    url: '/api/kv-store/test-key',
    payload: { value: 'test-value' }
  });
  
  assert.strictEqual(setResponse.statusCode, 200);
  const setData = JSON.parse(setResponse.body);
  assert.strictEqual(setData.key, 'test-key');
  assert.strictEqual(setData.value, 'test-value');
  
  // Get the value
  const getResponse = await fastify.inject({
    method: 'GET',
    url: '/api/kv-store/test-key'
  });
  
  assert.strictEqual(getResponse.statusCode, 200);
  const getData = JSON.parse(getResponse.body);
  assert.strictEqual(getData.key, 'test-key');
  assert.strictEqual(getData.value, 'test-value');
  
  await stop({});
  await fastify.close();
});

test('KV Store - API Routes - Delete', async () => {
  const fastify = Fastify();
  await start();
  registerRoutes(fastify);
  
  // Set a value first
  await fastify.inject({
    method: 'POST',
    url: '/api/kv-store/delete-key',
    payload: { value: 'to-delete' }
  });
  
  // Delete the key
  const deleteResponse = await fastify.inject({
    method: 'DELETE',
    url: '/api/kv-store/delete-key'
  });
  
  assert.strictEqual(deleteResponse.statusCode, 200);
  const deleteData = JSON.parse(deleteResponse.body);
  assert.strictEqual(deleteData.key, 'delete-key');
  
  // Verify it's deleted
  const getResponse = await fastify.inject({
    method: 'GET',
    url: '/api/kv-store/delete-key'
  });
  
  assert.strictEqual(getResponse.statusCode, 404);
  
  await stop({});
  await fastify.close();
});

