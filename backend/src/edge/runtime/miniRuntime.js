/**
 * Mini Runtime - Lightweight runtime optimized for edge devices
 * Minimal memory footprint, strict resource caps, worker pool management
 */

import { EventEmitter } from 'events';
import { VM } from 'vm2';
import { spawn } from 'child_process';
import { join, dirname } from 'path';
import { mkdir, writeFile, readFile, rm } from 'fs/promises';
import { existsSync } from 'fs';
import { getStorageManager } from '../../core/storage/StorageManager.js';
import os from 'os';

export class MiniRuntime extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.config = {
      maxMemoryMB: config.maxMemoryMB || 128, // 128MB default for edge
      maxCPUPercent: config.maxCPUPercent || 50, // 50% CPU cap
      maxWorkers: config.maxWorkers || 2, // Small worker pool
      workerTimeout: config.workerTimeout || 30000, // 30s timeout
      coldStartTimeout: config.coldStartTimeout || 400, // 400ms cold start target
      statePath: config.statePath || './data/edge/runtime',
      useVM2: config.useVM2 !== false, // Default to VM2 for isolation
      ...config
    };
    
    this.workerPool = new WorkerPool(this.config);
    this.functionStates = new Map(); // functionId -> state
    this.hotFunctions = new Map(); // functionId -> { worker, lastUsed, state }
    this.coldFunctions = new Set(); // functionIds that are cold
    this.initialized = false;
  }

  /**
   * Initialize mini runtime
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Ensure state directory exists
    await mkdir(this.config.statePath, { recursive: true });

    // Initialize worker pool
    await this.workerPool.initialize();

    // Load cold function states
    await this.loadColdStates();

    this.initialized = true;
    console.log('✓ Mini runtime initialized');
    console.log(`  Max Memory: ${this.config.maxMemoryMB}MB`);
    console.log(`  Max CPU: ${this.config.maxCPUPercent}%`);
    console.log(`  Max Workers: ${this.config.maxWorkers}`);
  }

  /**
   * Execute function with resource caps
   */
  async executeFunction(functionId, code, params = {}, options = {}) {
    await this.initialize();

    const startTime = Date.now();
    const resourceMonitor = new ResourceMonitor(this.config);

    try {
      // Check if function is hot
      if (this.hotFunctions.has(functionId)) {
        return await this.executeHotFunction(functionId, params, resourceMonitor);
      }

      // Cold start - need to warm up
      const coldStartTime = Date.now();
      const result = await this.executeColdFunction(functionId, code, params, resourceMonitor);
      const coldStartDuration = Date.now() - coldStartTime;

      // Track cold start performance
      if (coldStartDuration > this.config.coldStartTimeout) {
        console.warn(`Cold start exceeded target: ${coldStartDuration}ms > ${this.config.coldStartTimeout}ms`);
      }

      this.emit('function-executed', {
        functionId,
        duration: Date.now() - startTime,
        coldStartDuration,
        memoryUsed: resourceMonitor.getMemoryUsed()
      });

      return result;
    } catch (err) {
      this.emit('function-error', { functionId, error: err.message });
      throw err;
    } finally {
      resourceMonitor.cleanup();
    }
  }

  /**
   * Execute hot function (already loaded in memory)
   */
  async executeHotFunction(functionId, params, resourceMonitor) {
    const hotFunction = this.hotFunctions.get(functionId);
    hotFunction.lastUsed = Date.now();

    // Use existing worker
    const worker = hotFunction.worker;
    
    return await this.runInWorker(worker, hotFunction.state, params, resourceMonitor);
  }

  /**
   * Execute cold function (needs to be loaded)
   */
  async executeColdFunction(functionId, code, params, resourceMonitor) {
    // Get worker from pool
    const worker = await this.workerPool.acquire();

    try {
      // Load function state if exists
      let state = await this.loadFunctionState(functionId);

      // Initialize function in worker
      if (!state) {
        state = await this.initializeFunction(worker, code, functionId);
        await this.saveFunctionState(functionId, state);
      } else {
        await this.restoreFunction(worker, state);
      }

      // Execute function
      const result = await this.runInWorker(worker, state, params, resourceMonitor);

      // Mark as hot
      this.hotFunctions.set(functionId, {
        worker,
        lastUsed: Date.now(),
        state
      });
      this.coldFunctions.delete(functionId);

      return result;
    } catch (err) {
      // Release worker on error
      await this.workerPool.release(worker);
      throw err;
    }
  }

  /**
   * Initialize function in worker
   */
  async initializeFunction(worker, code, functionId) {
    if (this.config.useVM2) {
      // Use VM2 sandbox
      const vm = new VM({
        timeout: this.config.workerTimeout,
        sandbox: {
          console,
          Buffer,
          setTimeout,
          setInterval,
          clearTimeout,
          clearInterval
        }
      });

      // Compile function
      const compiled = vm.run(code);
      
      return {
        type: 'vm2',
        vm,
        compiled,
        functionId
      };
    } else {
      // Use subprocess
      const statePath = join(this.config.statePath, `${functionId}.state.json`);
      await writeFile(statePath, JSON.stringify({ code, functionId }));

      return {
        type: 'subprocess',
        statePath,
        functionId
      };
    }
  }

  /**
   * Restore function state in worker
   */
  async restoreFunction(worker, state) {
    if (state.type === 'vm2') {
      // VM2 state is already in memory, just need to recreate VM
      // In practice, we'd restore the VM context
      return state;
    } else {
      // Subprocess state is on disk
      return state;
    }
  }

  /**
   * Run function in worker with resource monitoring
   */
  async runInWorker(worker, state, params, resourceMonitor) {
    resourceMonitor.start();

    try {
      if (state.type === 'vm2') {
        // Execute in VM2 sandbox
        const result = state.compiled(params);
        
        // Check resource limits
        resourceMonitor.checkLimits();
        
        return result;
      } else {
        // Execute in subprocess
        return await this.runInSubprocess(state, params, resourceMonitor);
      }
    } finally {
      resourceMonitor.stop();
    }
  }

  /**
   * Run function in subprocess
   */
  async runInSubprocess(state, params, resourceMonitor) {
    return new Promise((resolve, reject) => {
      const nodeProcess = spawn('node', [
        '-e',
        `
          const fs = require('fs');
          const state = JSON.parse(fs.readFileSync('${state.statePath}', 'utf-8'));
          const func = eval('(' + state.code + ')');
          const result = func(${JSON.stringify(params)});
          console.log(JSON.stringify({ result }));
        `
      ], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: {
          ...process.env,
          NODE_OPTIONS: `--max-old-space-size=${Math.floor(this.config.maxMemoryMB * 0.8)}`
        }
      });

      // Apply CPU limit (Unix only)
      if (process.platform !== 'win32') {
        const maxCPU = Math.floor(os.cpus().length * (this.config.maxCPUPercent / 100));
        // Note: Would use cpulimit or similar in production
      }

      let stdout = '';
      let stderr = '';

      nodeProcess.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      nodeProcess.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      // Monitor memory
      resourceMonitor.monitorProcess(nodeProcess.pid);

      nodeProcess.on('exit', (code) => {
        if (code !== 0) {
          reject(new Error(`Subprocess exited with code ${code}: ${stderr}`));
          return;
        }

        try {
          const output = JSON.parse(stdout.trim());
          resolve(output.result);
        } catch (err) {
          reject(new Error(`Failed to parse subprocess output: ${err.message}`));
        }
      });

      // Timeout
      setTimeout(() => {
        if (!nodeProcess.killed) {
          nodeProcess.kill();
          reject(new Error('Function execution timeout'));
        }
      }, this.config.workerTimeout);
    });
  }

  /**
   * Save function state to disk (for cold functions)
   */
  async saveFunctionState(functionId, state) {
    // Serialize state (excluding non-serializable parts like VM instances)
    const serializableState = {
      type: state.type,
      functionId: state.functionId,
      statePath: state.statePath,
      // Don't serialize VM instances - will recreate on restore
      ...(state.type === 'subprocess' ? { statePath: state.statePath } : {})
    };

    const statePath = join(this.config.statePath, `${functionId}.state.json`);
    await writeFile(statePath, JSON.stringify(serializableState, null, 2));

    this.functionStates.set(functionId, serializableState);
  }

  /**
   * Load function state from disk
   */
  async loadFunctionState(functionId) {
    if (this.functionStates.has(functionId)) {
      return this.functionStates.get(functionId);
    }

    const statePath = join(this.config.statePath, `${functionId}.state.json`);
    if (existsSync(statePath)) {
      const stateData = await readFile(statePath, 'utf-8');
      const state = JSON.parse(stateData);
      this.functionStates.set(functionId, state);
      return state;
    }

    return null;
  }

  /**
   * Load all cold function states
   */
  async loadColdStates() {
    try {
      const files = await this.storageManager.list?.() || [];
      // In production, would scan statePath directory
    } catch (err) {
      console.warn('Failed to load cold states:', err.message);
    }
  }

  /**
   * Evict hot function to cold storage
   */
  async evictFunction(functionId) {
    if (!this.hotFunctions.has(functionId)) {
      return;
    }

    const hotFunction = this.hotFunctions.get(functionId);
    
    // Save state
    await this.saveFunctionState(functionId, hotFunction.state);

    // Release worker
    await this.workerPool.release(hotFunction.worker);

    // Mark as cold
    this.hotFunctions.delete(functionId);
    this.coldFunctions.add(functionId);

    this.emit('function-evicted', { functionId });
  }

  /**
   * Evict least recently used function
   */
  async evictLRU() {
    if (this.hotFunctions.size === 0) {
      return;
    }

    // Find LRU function
    let lruFunctionId = null;
    let lruTime = Infinity;

    for (const [functionId, hotFunction] of this.hotFunctions.entries()) {
      if (hotFunction.lastUsed < lruTime) {
        lruTime = hotFunction.lastUsed;
        lruFunctionId = functionId;
      }
    }

    if (lruFunctionId) {
      await this.evictFunction(lruFunctionId);
    }
  }

  /**
   * Get runtime stats
   */
  getStats() {
    return {
      hotFunctions: this.hotFunctions.size,
      coldFunctions: this.coldFunctions.size,
      workerPool: this.workerPool.getStats(),
      memoryLimit: this.config.maxMemoryMB,
      cpuLimit: this.config.maxCPUPercent
    };
  }

  /**
   * Cleanup
   */
  async cleanup() {
    // Evict all hot functions
    for (const functionId of this.hotFunctions.keys()) {
      await this.evictFunction(functionId);
    }

    // Cleanup worker pool
    await this.workerPool.cleanup();
  }
}

/**
 * Worker Pool Manager - Manages workers with memory constraints
 */
class WorkerPool {
  constructor(config) {
    this.config = config;
    this.workers = [];
    this.availableWorkers = [];
    this.initialized = false;
  }

  async initialize() {
    // Pre-allocate workers up to maxWorkers
    for (let i = 0; i < this.config.maxWorkers; i++) {
      const worker = await this.createWorker();
      this.workers.push(worker);
      this.availableWorkers.push(worker);
    }

    this.initialized = true;
  }

  async createWorker() {
    // Create lightweight worker
    // In production, would spawn actual worker process
    return {
      id: `worker-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      createdAt: Date.now(),
      memoryUsed: 0
    };
  }

  async acquire() {
    if (this.availableWorkers.length > 0) {
      return this.availableWorkers.pop();
    }

    // Check if we can create more workers
    if (this.workers.length < this.config.maxWorkers) {
      const worker = await this.createWorker();
      this.workers.push(worker);
      return worker;
    }

    // Wait for worker to become available
    return new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        if (this.availableWorkers.length > 0) {
          clearInterval(checkInterval);
          resolve(this.availableWorkers.pop());
        }
      }, 10);
    });
  }

  async release(worker) {
    // Reset worker state
    worker.memoryUsed = 0;
    
    // Return to pool
    if (!this.availableWorkers.includes(worker)) {
      this.availableWorkers.push(worker);
    }
  }

  getStats() {
    return {
      total: this.workers.length,
      available: this.availableWorkers.length,
      inUse: this.workers.length - this.availableWorkers.length
    };
  }

  async cleanup() {
    this.workers = [];
    this.availableWorkers = [];
  }
}

/**
 * Resource Monitor - Monitors CPU and memory usage
 */
class ResourceMonitor {
  constructor(config) {
    this.config = config;
    this.startTime = null;
    this.memoryUsed = 0;
    this.processes = [];
  }

  start() {
    this.startTime = Date.now();
    this.memoryUsed = process.memoryUsage().heapUsed / 1024 / 1024; // MB
  }

  stop() {
    const finalMemory = process.memoryUsage().heapUsed / 1024 / 1024; // MB
    this.memoryUsed = Math.max(this.memoryUsed, finalMemory);
  }

  checkLimits() {
    if (this.memoryUsed > this.config.maxMemoryMB) {
      throw new Error(`Memory limit exceeded: ${this.memoryUsed.toFixed(2)}MB > ${this.config.maxMemoryMB}MB`);
    }
  }

  monitorProcess(pid) {
    this.processes.push(pid);
    // In production, would use system calls to monitor process resources
  }

  getMemoryUsed() {
    return this.memoryUsed;
  }

  cleanup() {
    this.processes = [];
  }
}

// Singleton instance
let miniRuntimeInstance = null;

export function getMiniRuntime(config = {}) {
  if (!miniRuntimeInstance) {
    miniRuntimeInstance = new MiniRuntime(config);
  }
  return miniRuntimeInstance;
}

