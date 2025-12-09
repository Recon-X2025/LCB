/**
 * Generate API Documentation
 * Creates OpenAPI spec and Postman collection
 */

import { saveOpenAPISpec } from '../backend/src/api/openapi.js';
import { writeFile } from 'fs/promises';
import { join } from 'path';

async function generateAPIDocs() {
  console.log('Generating API documentation...\n');

  // Generate OpenAPI spec
  const specPath = await saveOpenAPISpec('./docs/openapi.json');
  console.log(`✓ OpenAPI spec: ${specPath}`);

  // Generate Postman collection
  const postmanCollection = {
    info: {
      name: 'Local Cloud in a Box API',
      description: 'API collection for Local Cloud in a Box',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: [
      {
        key: 'baseUrl',
        value: 'http://localhost:3001',
        type: 'string',
      },
    ],
    item: [
      {
        name: 'Health',
        item: [
          {
            name: 'Health Check',
            request: {
              method: 'GET',
              header: [],
              url: {
                raw: '{{baseUrl}}/health',
                host: ['{{baseUrl}}'],
                path: ['health'],
              },
            },
          },
        ],
      },
      {
        name: 'Auth',
        item: [
          {
            name: 'Login',
            request: {
              method: 'POST',
              header: [
                {
                  key: 'Content-Type',
                  value: 'application/json',
                },
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({
                  username: 'admin',
                  password: 'admin',
                  tenant: 'default',
                }, null, 2),
              },
              url: {
                raw: '{{baseUrl}}/api/auth/login',
                host: ['{{baseUrl}}'],
                path: ['api', 'auth', 'login'],
              },
            },
          },
        ],
      },
      {
        name: 'Storage',
        item: [
          {
            name: 'Get Value',
            request: {
              method: 'GET',
              header: [],
              url: {
                raw: '{{baseUrl}}/api/kv-store/test-key',
                host: ['{{baseUrl}}'],
                path: ['api', 'kv-store', 'test-key'],
              },
            },
          },
          {
            name: 'Set Value',
            request: {
              method: 'POST',
              header: [
                {
                  key: 'Content-Type',
                  value: 'application/json',
                },
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({
                  value: { data: 'test' },
                }, null, 2),
              },
              url: {
                raw: '{{baseUrl}}/api/kv-store/test-key',
                host: ['{{baseUrl}}'],
                path: ['api', 'kv-store', 'test-key'],
              },
            },
          },
        ],
      },
    ],
  };

  const postmanPath = join(process.cwd(), 'docs', 'postman-collection.json');
  await writeFile(postmanPath, JSON.stringify(postmanCollection, null, 2), 'utf-8');
  console.log(`✓ Postman collection: ${postmanPath}`);

  console.log('\n✓ API documentation generated successfully!');
}

generateAPIDocs().catch(err => {
  console.error('Error generating API docs:', err);
  process.exit(1);
});

