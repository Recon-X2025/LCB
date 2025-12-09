/**
 * Automation Engine - Executes automation scripts in sandboxed environment
 */

import { spawn } from 'child_process';
import { writeFile, mkdir, readFile } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { getAutomationScripts } from './automationScripts.js';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getFunctionRuntime } from '../compute/FunctionRuntime.js';

export class AutomationEngine {
  constructor() {
    this.scripts = getAutomationScripts();
    this.storageManager = null;
    this.functionRuntime = null;
    this.sandboxPath = './data/automation-sandbox';
  }

  /**
   * Initialize engine
   */
  async initialize() {
    await this.scripts.initialize();
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    await mkdir(this.sandboxPath, { recursive: true });
    
    // Get function runtime (may be null if not initialized)
    try {
      const { FunctionRuntime } = await import('../compute/FunctionRuntime.js');
      // Function runtime is a singleton, we'll get it when needed
    } catch (err) {
      console.warn('Function runtime not available for automation engine');
    }
  }

  /**
   * Create execution context for script
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Execution context
   */
  async createContext(tenant = 'default') {
    return {
      tenant,
      // KV Store API
      kv: {
        get: async (key) => {
          const tenantKey = `${tenant}.kv.${key}`;
          return await this.storageManager.get(tenantKey);
        },
        put: async (key, value) => {
          const tenantKey = `${tenant}.kv.${key}`;
          return await this.storageManager.put(tenantKey, value);
        },
        delete: async (key) => {
          const tenantKey = `${tenant}.kv.${key}`;
          return await this.storageManager.delete(tenantKey);
        },
        list: async (prefix = '') => {
          const tenantPrefix = `${tenant}.kv.${prefix}`;
          const keys = await this.storageManager.list(tenantPrefix);
          return keys.map(key => key.replace(`${tenant}.kv.`, ''));
        }
      },
      // Queue API (simplified - would need actual queue service)
      queue: {
        push: async (queueName, message) => {
          // This would integrate with actual queue service
          console.log(`[Automation] Queue push: ${queueName}`, message);
          return { success: true };
        },
        pop: async (queueName) => {
          // This would integrate with actual queue service
          console.log(`[Automation] Queue pop: ${queueName}`);
          return null;
        }
      },
      // Function execution API
      executeFunction: async (functionId, params = {}) => {
        try {
          const { FunctionRuntime } = await import('../compute/FunctionRuntime.js');
          const functionRuntime = new FunctionRuntime();
          const context = { tenant };
          return await functionRuntime.executeFunction(functionId, params, context);
        } catch (err) {
          throw new Error(`Failed to execute function ${functionId}: ${err.message}`);
        }
      },
      // Service call API (placeholder)
      callService: async (serviceName, method, params = {}) => {
        console.log(`[Automation] Service call: ${serviceName}.${method}`, params);
        return { success: true, result: null };
      },
      // Logging
      log: (...args) => {
        console.log(`[Automation]`, ...args);
      }
    };
  }

  /**
   * Execute an automation script
   * @param {string} scriptId - Script ID
   * @param {object} params - Execution parameters
   * @returns {Promise<object>} - Execution result
   */
  async executeScript(scriptId, params = {}) {
    const script = await this.scripts.getScript(scriptId);
    if (!script) {
      throw new Error(`Script ${scriptId} not found`);
    }

    const tenant = script.tenant || 'default';
    const context = await this.createContext(tenant);

    // Create sandbox
    const sandboxId = `automation-${scriptId}-${Date.now()}`;
    const sandboxDir = join(this.sandboxPath, sandboxId);
    await mkdir(sandboxDir, { recursive: true });

    // Create API helper module file
    const apiModuleCode = `const http = require('http');

// KV Store API - Direct storage access via tenant prefix
exports.kv = {
  get: async (key) => {
    const tenant = process.env.TENANT || 'default';
    // Note: In production, this would call the actual storage manager
    // For now, we'll use a simplified approach
    return new Promise((resolve, reject) => {
      const req = http.request({
        hostname: 'localhost',
        port: 3001,
        path: \`/api/kv-store/get?key=\${encodeURIComponent(key)}\`,
        method: 'GET',
        headers: { 'Cookie': process.env.SESSION_COOKIE || '' }
      }, (res) => {
        let data = '';
        res.on('data', (chunk) => data += chunk);
        res.on('end', () => {
          try {
            const result = JSON.parse(data);
            resolve(result.value);
          } catch (e) {
            reject(e);
          }
        });
      });
      req.on('error', reject);
      req.end();
    });
  },
  put: async (key, value) => {
    return new Promise((resolve, reject) => {
      const data = JSON.stringify({ key, value });
      const req = http.request({
        hostname: 'localhost',
        port: 3001,
        path: '/api/kv-store/put',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': data.length,
          'Cookie': process.env.SESSION_COOKIE || ''
        }
      }, (res) => {
        let response = '';
        res.on('data', (chunk) => response += chunk);
        res.on('end', () => resolve(JSON.parse(response)));
      });
      req.on('error', reject);
      req.write(data);
      req.end();
    });
  },
  delete: async (key) => {
    return new Promise((resolve, reject) => {
      const req = http.request({
        hostname: 'localhost',
        port: 3001,
        path: \`/api/kv-store/delete?key=\${encodeURIComponent(key)}\`,
        method: 'DELETE',
        headers: { 'Cookie': process.env.SESSION_COOKIE || '' }
      }, (res) => {
        let data = '';
        res.on('data', (chunk) => data += chunk);
        res.on('end', () => resolve(JSON.parse(data)));
      });
      req.on('error', reject);
      req.end();
    });
  },
  list: async (prefix = '') => {
    return new Promise((resolve, reject) => {
      const req = http.request({
        hostname: 'localhost',
        port: 3001,
        path: \`/api/kv-store/list?prefix=\${encodeURIComponent(prefix)}\`,
        method: 'GET',
        headers: { 'Cookie': process.env.SESSION_COOKIE || '' }
      }, (res) => {
        let data = '';
        res.on('data', (chunk) => data += chunk);
        res.on('end', () => {
          try {
            const result = JSON.parse(data);
            resolve(result.keys || []);
          } catch (e) {
            reject(e);
          }
        });
      });
      req.on('error', reject);
      req.end();
    });
  }
};

// Queue API
exports.queue = {
  push: async (queueName, message) => {
    return new Promise((resolve, reject) => {
      const data = JSON.stringify({ message });
      const req = http.request({
        hostname: 'localhost',
        port: 3001,
        path: \`/api/queue/\${queueName}/push\`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': data.length,
          'Cookie': process.env.SESSION_COOKIE || ''
        }
      }, (res) => {
        let response = '';
        res.on('data', (chunk) => response += chunk);
        res.on('end', () => resolve(JSON.parse(response)));
      });
      req.on('error', reject);
      req.write(data);
      req.end();
    });
  },
  pop: async (queueName) => {
    return new Promise((resolve, reject) => {
      const req = http.request({
        hostname: 'localhost',
        port: 3001,
        path: \`/api/queue/\${queueName}/pop\`,
        method: 'POST',
        headers: { 'Cookie': process.env.SESSION_COOKIE || '' }
      }, (res) => {
        let data = '';
        res.on('data', (chunk) => data += chunk);
        res.on('end', () => {
          try {
            const result = JSON.parse(data);
            resolve(result.message || null);
          } catch (e) {
            reject(e);
          }
        });
      });
      req.on('error', reject);
      req.end();
    });
  }
};

// Function execution API
exports.executeFunction = async (functionId, params = {}) => {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({ params });
    const req = http.request({
      hostname: 'localhost',
      port: 3001,
      path: \`/api/compute/functions/\${functionId}/execute\`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length,
        'Cookie': process.env.SESSION_COOKIE || ''
      }
    }, (res) => {
      let response = '';
      res.on('data', (chunk) => response += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(response));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
};

// Service call API
exports.callService = async (serviceName, method, params = {}) => {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(params);
    const req = http.request({
      hostname: 'localhost',
      port: 3001,
      path: \`/api/services/\${serviceName}/\${method}\`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length,
        'Cookie': process.env.SESSION_COOKIE || ''
      }
    }, (res) => {
      let response = '';
      res.on('data', (chunk) => response += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(response));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
};

// Logging
exports.log = (...args) => {
  console.log('[Automation]', ...args);
};
`;

    // Write API module file
    const apiModuleFile = join(sandboxDir, 'api.js');
    await writeFile(apiModuleFile, apiModuleCode, 'utf-8');

    // Create wrapper script
    const wrapperCode = `
      // Load APIs
      const api = require('./api.js');
      
      // Make APIs available globally
      global.kv = api.kv;
      global.queue = api.queue;
      global.executeFunction = api.executeFunction;
      global.callService = api.callService;
      global.log = api.log;
      global.params = ${JSON.stringify(params)};
      global.tenant = '${tenant}';
      
      // Execute user script
      ${script.code}
    `;

    const wrapperFile = join(sandboxDir, 'wrapper.js');
    await writeFile(wrapperFile, wrapperCode, 'utf-8');

    // Execute in subprocess
    return new Promise((resolve, reject) => {
      const child = spawn('node', [wrapperFile], {
        cwd: sandboxDir,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: {
          ...process.env,
          NODE_ENV: 'production'
        }
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve({
            success: true,
            stdout: stdout.trim(),
            stderr: stderr.trim(),
            exitCode: code
          });
        } else {
          reject({
            success: false,
            stdout: stdout.trim(),
            stderr: stderr.trim(),
            exitCode: code,
            error: stderr || 'Script execution failed'
          });
        }
      });

      child.on('error', (err) => {
        reject({
          success: false,
          error: err.message
        });
      });

      // Set timeout (5 minutes)
      setTimeout(() => {
        child.kill('SIGTERM');
        reject({
          success: false,
          error: 'Script execution timeout (5 minutes)'
        });
      }, 5 * 60 * 1000);
    });
  }
}

// Singleton instance
let engineInstance = null;

/**
 * Get the global automation engine instance
 * @returns {AutomationEngine}
 */
export function getAutomationEngine() {
  if (!engineInstance) {
    engineInstance = new AutomationEngine();
  }
  return engineInstance;
}

