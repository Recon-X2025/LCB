/**
 * OpenAPI/Swagger Specification Generator
 */

import { getStorageManager } from '../core/storage/StorageManager.js';

/**
 * Generate OpenAPI 3.0 specification
 */
export function generateOpenAPISpec() {
  const spec = {
    openapi: '3.0.0',
    info: {
      title: 'Local Cloud in a Box API',
      version: '1.0.0',
      description: 'API documentation for Local Cloud in a Box',
      contact: {
        name: 'Local Cloud Support',
      },
    },
    servers: [
      {
        url: 'http://localhost:3001',
        description: 'Local development server',
      },
    ],
    tags: [
      { name: 'Health', description: 'Health check endpoints' },
      { name: 'Auth', description: 'Authentication endpoints' },
      { name: 'Storage', description: 'Storage operations' },
      { name: 'Functions', description: 'Function execution' },
      { name: 'Queue', description: 'Queue operations' },
      { name: 'Monitoring', description: 'Metrics and monitoring' },
      { name: 'License', description: 'License management' },
    ],
    paths: {
      '/health': {
        get: {
          tags: ['Health'],
          summary: 'Health check',
          responses: {
            '200': {
              description: 'Service is healthy',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string', example: 'ok' },
                      timestamp: { type: 'string', format: 'date-time' },
                      uptime: { type: 'number' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/api/auth/login': {
        post: {
          tags: ['Auth'],
          summary: 'User login',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['username', 'password'],
                  properties: {
                    username: { type: 'string' },
                    password: { type: 'string', format: 'password' },
                    tenant: { type: 'string', default: 'default' },
                    totpToken: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Login successful',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      success: { type: 'boolean' },
                      user: { type: 'object' },
                    },
                  },
                },
              },
            },
            '401': {
              description: 'Invalid credentials',
            },
          },
        },
      },
      '/api/kv-store/{key}': {
        get: {
          tags: ['Storage'],
          summary: 'Get value from KV store',
          parameters: [
            {
              name: 'key',
              in: 'path',
              required: true,
              schema: { type: 'string' },
            },
          ],
          responses: {
            '200': {
              description: 'Value retrieved',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                  },
                },
              },
            },
            '404': {
              description: 'Key not found',
            },
          },
        },
        post: {
          tags: ['Storage'],
          summary: 'Set value in KV store',
          parameters: [
            {
              name: 'key',
              in: 'path',
              required: true,
              schema: { type: 'string' },
            },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['value'],
                  properties: {
                    value: { type: 'object' },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Value stored',
            },
          },
        },
        delete: {
          tags: ['Storage'],
          summary: 'Delete value from KV store',
          parameters: [
            {
              name: 'key',
              in: 'path',
              required: true,
              schema: { type: 'string' },
            },
          ],
          responses: {
            '200': {
              description: 'Value deleted',
            },
          },
        },
      },
      '/api/monitoring/system': {
        get: {
          tags: ['Monitoring'],
          summary: 'Get system metrics',
          responses: {
            '200': {
              description: 'System metrics',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      cpu: { type: 'object' },
                      memory: { type: 'object' },
                      disk: { type: 'object' },
                      uptime: { type: 'number' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/api/license': {
        get: {
          tags: ['License'],
          summary: 'Get license information',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': {
              description: 'License information',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      license: { type: 'object' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'sessionId',
        },
      },
    },
  };

  return spec;
}

/**
 * Save OpenAPI spec to file
 */
export async function saveOpenAPISpec(outputPath = './docs/openapi.json') {
  const spec = generateOpenAPISpec();
  const { writeFile, mkdir } = await import('fs/promises');
  const { dirname } = await import('path');
  const { fileURLToPath } = await import('url');

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = dirname(__filename);
  const fullPath = outputPath.startsWith('/') 
    ? outputPath 
    : join(__dirname, '../../', outputPath);

  await mkdir(dirname(fullPath), { recursive: true });
  await writeFile(fullPath, JSON.stringify(spec, null, 2), 'utf-8');

  console.log(`✓ OpenAPI spec saved to ${fullPath}`);
  return fullPath;
}

