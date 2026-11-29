/**
 * API Integration Tests
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { registerRoutes } from '../src/api/routes.js';

describe('API Routes', () => {
  let fastify;

  beforeAll(async () => {
    fastify = Fastify({ logger: false });
    await fastify.register(import('@fastify/cors'));
    await fastify.register(import('@fastify/cookie'));
    await fastify.register(import('@fastify/session'), {
      secret: 'test-secret-for-fastify-session-tests-32chars',
    });

    // Mock services for testing
    const mockServiceRegistry = new Map();
    const mockFunctionRuntime = null;
    const mockTriggerManager = null;

    await registerRoutes(fastify, mockServiceRegistry, mockFunctionRuntime, mockTriggerManager);
    await fastify.ready();
  });

  afterAll(async () => {
    await fastify.close();
  });

  it('should respond to health check', async () => {
    const response = await fastify.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.status).toBe('ok');
  });

  it('should require authentication for protected routes', async () => {
    const response = await fastify.inject({
      method: 'GET',
      url: '/api/services',
    });

    expect(response.statusCode).toBe(401);
  });

  it('should handle CORS preflight', async () => {
    const response = await fastify.inject({
      method: 'OPTIONS',
      url: '/api/services',
      headers: {
        'Origin': 'http://localhost:3000',
        'Access-Control-Request-Method': 'GET',
      },
    });

    expect(response.statusCode).toBe(204);
  });
});

