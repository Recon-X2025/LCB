import { test } from 'node:test';
import assert from 'node:assert';
import { start, stop, registerRoutes } from './index.js';
import Fastify from 'fastify';

test('File Storage - Start and Stop', async () => {
  const instance = await start();
  assert.strictEqual(instance.status, 'running');
  assert.strictEqual(instance.storage, 'sqlite');
  assert.ok(instance.filesPath);
  
  await stop(instance);
  assert.strictEqual(instance.status, 'stopped');
});

test('File Storage - API Routes - Upload and Download', async () => {
  const fastify = Fastify();
  await start();
  registerRoutes(fastify);
  
  // Upload a file
  const uploadResponse = await fastify.inject({
    method: 'POST',
    url: '/api/file-storage/upload',
    payload: {
      filename: 'test.txt',
      content: 'Hello, World!',
      metadata: { type: 'text' }
    }
  });
  
  assert.strictEqual(uploadResponse.statusCode, 200);
  const uploadData = JSON.parse(uploadResponse.body);
  assert.strictEqual(uploadData.filename, 'test.txt');
  assert.strictEqual(uploadData.metadata.size, 13);
  
  // Get file metadata
  const metadataResponse = await fastify.inject({
    method: 'GET',
    url: '/api/file-storage/test.txt/metadata'
  });
  
  assert.strictEqual(metadataResponse.statusCode, 200);
  const metadataData = JSON.parse(metadataResponse.body);
  assert.strictEqual(metadataData.filename, 'test.txt');
  
  // Download the file
  const downloadResponse = await fastify.inject({
    method: 'GET',
    url: '/api/file-storage/test.txt'
  });
  
  assert.strictEqual(downloadResponse.statusCode, 200);
  const downloadData = JSON.parse(downloadResponse.body);
  assert.strictEqual(downloadData.filename, 'test.txt');
  assert.strictEqual(downloadData.content, 'Hello, World!');
  
  // Delete the file
  const deleteResponse = await fastify.inject({
    method: 'DELETE',
    url: '/api/file-storage/test.txt'
  });
  
  assert.strictEqual(deleteResponse.statusCode, 200);
  
  // Verify file is deleted
  const verifyResponse = await fastify.inject({
    method: 'GET',
    url: '/api/file-storage/test.txt'
  });
  
  assert.strictEqual(verifyResponse.statusCode, 404);
  
  await stop({});
  await fastify.close();
});

