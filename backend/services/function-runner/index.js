import { createStorage } from '../../src/core/storage.js';
import { writeFile, readFile, unlink } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let storage = null;
let functionsBasePath = null;
let fastifyInstance = null;

/**
 * Register API routes for function-runner service
 */
export function registerRoutes(fastify) {
  fastifyInstance = fastify;
  
  // Register a function
  fastify.post('/api/function-runner/register', async (request, reply) => {
    const { name, code, runtime = 'nodejs' } = request.body;
    
    if (!name || !code) {
      return reply.code(400).send({
        error: 'name and code are required'
      });
    }
    
    if (runtime !== 'nodejs') {
      return reply.code(400).send({
        error: 'Only nodejs runtime is currently supported'
      });
    }
    
    try {
      // Validate code is valid JavaScript
      try {
        new Function(code);
      } catch (err) {
        return reply.code(400).send({
          error: `Invalid JavaScript code: ${err.message}`
        });
      }
      
      // Save function
      const funcPath = join(functionsBasePath, `${name}.js`);
      await writeFile(funcPath, code, 'utf-8');
      
      const funcMetadata = {
        name,
        runtime,
        registeredAt: new Date().toISOString(),
        path: funcPath
      };
      
      await storage.set(`function:${name}`, funcMetadata);
      
      return {
        name,
        metadata: funcMetadata,
        message: 'Function registered successfully'
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Execute a function
  fastify.post('/api/function-runner/:name/execute', async (request, reply) => {
    const { name } = request.params;
    const { params = {} } = request.body;
    
    try {
      const metadata = await storage.get(`function:${name}`);
      
      if (!metadata) {
        return reply.code(404).send({
          error: 'Function not found'
        });
      }
      
      const funcPath = join(functionsBasePath, `${name}.js`);
      
      if (!existsSync(funcPath)) {
        return reply.code(404).send({
          error: 'Function code not found'
        });
      }
      
      // Read and execute function
      const code = await readFile(funcPath, 'utf-8');
      
      // Create a safe execution context
      const startTime = Date.now();
      let result;
      let error = null;
      
      try {
        // Wrap code in async function and execute
        const func = new Function('params', `
          return (async function() {
            ${code}
          })();
        `);
        
        result = await func(params);
      } catch (err) {
        error = {
          message: err.message,
          stack: err.stack
        };
      }
      
      const executionTime = Date.now() - startTime;
      
      // Store execution log
      const logEntry = {
        functionName: name,
        params,
        result: error ? null : result,
        error,
        executionTime,
        timestamp: new Date().toISOString()
      };
      
      const logsKey = `function-logs:${name}`;
      const logs = await storage.get(logsKey) || [];
      logs.push(logEntry);
      // Keep only last 100 executions
      if (logs.length > 100) {
        logs.shift();
      }
      await storage.set(logsKey, logs);
      
      if (error) {
        return reply.code(500).send({
          functionName: name,
          error,
          executionTime
        });
      }
      
      return {
        functionName: name,
        result,
        executionTime
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get function metadata
  fastify.get('/api/function-runner/:name', async (request, reply) => {
    const { name } = request.params;
    
    try {
      const metadata = await storage.get(`function:${name}`);
      
      if (!metadata) {
        return reply.code(404).send({
          error: 'Function not found'
        });
      }
      
      return { name, metadata };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get function execution logs
  fastify.get('/api/function-runner/:name/logs', async (request, reply) => {
    const { name } = request.params;
    const { limit = 50 } = request.query;
    
    try {
      const logsKey = `function-logs:${name}`;
      const logs = await storage.get(logsKey) || [];
      
      const limitedLogs = logs.slice(-parseInt(limit));
      
      return {
        functionName: name,
        logs: limitedLogs,
        count: limitedLogs.length,
        total: logs.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Delete a function
  fastify.delete('/api/function-runner/:name', async (request, reply) => {
    const { name } = request.params;
    
    try {
      const metadata = await storage.get(`function:${name}`);
      
      if (!metadata) {
        return reply.code(404).send({
          error: 'Function not found'
        });
      }
      
      // Delete function file
      const funcPath = join(functionsBasePath, `${name}.js`);
      if (existsSync(funcPath)) {
        await unlink(funcPath);
      }
      
      // Delete metadata and logs
      await storage.delete(`function:${name}`);
      await storage.delete(`function-logs:${name}`);
      
      return {
        name,
        message: 'Function deleted successfully'
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // List all functions
  fastify.get('/api/function-runner', async (request, reply) => {
    try {
      // Simplified - would scan storage in production
      return { functions: [], message: 'Function listing not fully implemented' };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
}

/**
 * Start the function-runner service
 */
export async function start() {
  console.log('🚀 Starting Function Runner service...');
  
  storage = createStorage('sqlite', {
    dbPath: './data/function-runner.db'
  });
  
  // Initialize functions directory
  functionsBasePath = join(__dirname, '../../../data/functions');
  const { mkdir } = await import('fs/promises');
  const { existsSync } = await import('fs');
  
  if (!existsSync(functionsBasePath)) {
    await mkdir(functionsBasePath, { recursive: true });
  }
  
  return {
    startedAt: new Date().toISOString(),
    status: 'running',
    storage: 'sqlite',
    functionsPath: functionsBasePath
  };
}

/**
 * Stop the function-runner service
 */
export async function stop(instance) {
  console.log('🛑 Stopping Function Runner service...');
  
  if (storage && storage.adapter && storage.adapter.close) {
    storage.adapter.close();
  }
  
  storage = null;
  fastifyInstance = null;
  
  if (instance) {
    instance.status = 'stopped';
    instance.stoppedAt = new Date().toISOString();
  }
  
  console.log('✓ Function Runner service stopped');
}

