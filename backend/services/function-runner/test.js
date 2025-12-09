import { test } from 'node:test';
import assert from 'node:assert';
import { start, stop, registerRoutes } from './index.js';
import Fastify from 'fastify';

test('Function Runner - Start and Stop', async () => {
  const instance = await start();
  assert.strictEqual(instance.status, 'running');
  assert.strictEqual(instance.storage, 'sqlite');
  assert.ok(instance.functionsPath);
  
  await stop(instance);
  assert.strictEqual(instance.status, 'stopped');
});

test('Function Runner - API Routes - Register and Execute', async () => {
  const fastify = Fastify();
  await start();
  registerRoutes(fastify);
  
  // Register a function
  const registerResponse = await fastify.inject({
    method: 'POST',
    url: '/api/function-runner/register',
    payload: {
      name: 'test-function',
      code: 'return params.x + params.y;',
      runtime: 'nodejs'
    }
  });
  
  assert.strictEqual(registerResponse.statusCode, 200);
  const registerData = JSON.parse(registerResponse.body);
  assert.strictEqual(registerData.name, 'test-function');
  
  // Get function metadata
  const getResponse = await fastify.inject({
    method: 'GET',
    url: '/api/function-runner/test-function'
  });
  
  assert.strictEqual(getResponse.statusCode, 200);
  const getData = JSON.parse(getResponse.body);
  assert.strictEqual(getData.name, 'test-function');
  
  // Execute the function
  const executeResponse = await fastify.inject({
    method: 'POST',
    url: '/api/function-runner/test-function/execute',
    payload: {
      params: { x: 5, y: 3 }
    }
  });
  
  assert.strictEqual(executeResponse.statusCode, 200);
  const executeData = JSON.parse(executeResponse.body);
  assert.strictEqual(executeData.functionName, 'test-function');
  assert.strictEqual(executeData.result, 8);
  
  // Get execution logs
  const logsResponse = await fastify.inject({
    method: 'GET',
    url: '/api/function-runner/test-function/logs'
  });
  
  assert.strictEqual(logsResponse.statusCode, 200);
  const logsData = JSON.parse(logsResponse.body);
  assert.strictEqual(logsData.functionName, 'test-function');
  assert.ok(logsData.logs.length > 0);
  
  // Delete the function
  const deleteResponse = await fastify.inject({
    method: 'DELETE',
    url: '/api/function-runner/test-function'
  });
  
  assert.strictEqual(deleteResponse.statusCode, 200);
  
  // Verify function is deleted
  const verifyResponse = await fastify.inject({
    method: 'GET',
    url: '/api/function-runner/test-function'
  });
  
  assert.strictEqual(verifyResponse.statusCode, 404);
  
  await stop({});
  await fastify.close();
});

