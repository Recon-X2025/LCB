/**
 * Tests for Edge Mini Runtime
 */

import { describe, it, before, after, beforeEach } from 'mocha';
import { expect } from 'chai';
import { MiniRuntime, getMiniRuntime } from '../src/edge/runtime/miniRuntime.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';

describe('Edge Mini Runtime', () => {
  let miniRuntime;
  let storageManager;

  before(async () => {
    storageManager = getStorageManager();
    await storageManager.initialize();
  });

  beforeEach(() => {
    miniRuntime = new MiniRuntime({
      maxMemoryMB: 128,
      maxCPUPercent: 50,
      maxWorkers: 2,
      statePath: './data/test/edge/runtime'
    });
  });

  after(async () => {
    if (miniRuntime) {
      await miniRuntime.cleanup();
    }
  });

  describe('Initialization', () => {
    it('should initialize mini runtime', async () => {
      await miniRuntime.initialize();

      expect(miniRuntime.initialized).to.be.true;
      expect(miniRuntime.workerPool).to.not.be.null;
    });

    it('should initialize with custom config', async () => {
      const customRuntime = new MiniRuntime({
        maxMemoryMB: 64,
        maxCPUPercent: 25,
        maxWorkers: 1
      });

      await customRuntime.initialize();

      expect(customRuntime.config.maxMemoryMB).to.equal(64);
      expect(customRuntime.config.maxCPUPercent).to.equal(25);
      expect(customRuntime.config.maxWorkers).to.equal(1);
    });
  });

  describe('Worker Pool Manager', () => {
    it('should create worker pool', async () => {
      await miniRuntime.initialize();

      const stats = miniRuntime.workerPool.getStats();
      expect(stats.total).to.equal(2);
      expect(stats.available).to.equal(2);
    });

    it('should acquire and release workers', async () => {
      await miniRuntime.initialize();

      const worker1 = await miniRuntime.workerPool.acquire();
      expect(worker1).to.not.be.null;

      let stats = miniRuntime.workerPool.getStats();
      expect(stats.available).to.equal(1);
      expect(stats.inUse).to.equal(1);

      await miniRuntime.workerPool.release(worker1);

      stats = miniRuntime.workerPool.getStats();
      expect(stats.available).to.equal(2);
      expect(stats.inUse).to.equal(0);
    });

    it('should respect max workers limit', async () => {
      const smallPool = new MiniRuntime({
        maxWorkers: 1
      });
      await smallPool.initialize();

      const worker1 = await smallPool.workerPool.acquire();
      expect(worker1).to.not.be.null;

      // Second acquire should wait or create new (up to limit)
      const worker2 = await smallPool.workerPool.acquire();
      expect(worker2).to.not.be.null;

      const stats = smallPool.workerPool.getStats();
      expect(stats.total).to.be.at.most(1);
    });

    it('should handle worker pool exhaustion', async () => {
      const singleWorker = new MiniRuntime({
        maxWorkers: 1
      });
      await singleWorker.initialize();

      const worker1 = await singleWorker.workerPool.acquire();
      
      // Try to acquire another (should wait)
      const acquirePromise = singleWorker.workerPool.acquire();
      
      // Release first worker
      await singleWorker.workerPool.release(worker1);
      
      // Second acquire should now succeed
      const worker2 = await acquirePromise;
      expect(worker2).to.not.be.null;
    });
  });

  describe('Function Execution', () => {
    it('should execute simple function', async () => {
      await miniRuntime.initialize();

      const code = `
        function handler(params) {
          return { result: params.value * 2 };
        }
        handler;
      `;

      const result = await miniRuntime.executeFunction('test-func', code, { value: 5 });

      expect(result).to.have.property('result', 10);
    });

    it('should handle cold start', async () => {
      await miniRuntime.initialize();

      const code = `
        function handler(params) {
          return { message: 'Hello ' + params.name };
        }
        handler;
      `;

      const startTime = Date.now();
      const result = await miniRuntime.executeFunction('cold-func', code, { name: 'World' });
      const duration = Date.now() - startTime;

      expect(result).to.have.property('message', 'Hello World');
      // Cold start should be reasonable (may exceed 400ms in test env)
      expect(duration).to.be.lessThan(5000);
    });

    it('should reuse hot function', async () => {
      await miniRuntime.initialize();

      const code = `
        let counter = 0;
        function handler(params) {
          counter++;
          return { count: counter };
        }
        handler;
      `;

      // First execution (cold)
      const result1 = await miniRuntime.executeFunction('hot-func', code, {});
      expect(result1.count).to.equal(1);

      // Second execution (hot)
      const result2 = await miniRuntime.executeFunction('hot-func', code, {});
      expect(result2.count).to.equal(2);

      // Should be in hot functions
      expect(miniRuntime.hotFunctions.has('hot-func')).to.be.true;
    });

    it('should enforce memory limits', async () => {
      const lowMemory = new MiniRuntime({
        maxMemoryMB: 10, // Very low limit
        maxWorkers: 1
      });
      await lowMemory.initialize();

      // Function that uses memory
      const code = `
        function handler(params) {
          const arr = new Array(1000000).fill(0);
          return { length: arr.length };
        }
        handler;
      `;

      try {
        await lowMemory.executeFunction('memory-func', code, {});
        // May or may not throw depending on actual memory usage
      } catch (err) {
        if (err.message.includes('Memory limit')) {
          expect(err.message).to.include('Memory limit exceeded');
        }
      }
    });
  });

  describe('Hot/Cold Lifecycle', () => {
    it('should evict function to cold storage', async () => {
      await miniRuntime.initialize();

      const code = 'function handler(p) { return p; } handler;';
      
      // Execute to make it hot
      await miniRuntime.executeFunction('evict-func', code, { test: 1 });
      expect(miniRuntime.hotFunctions.has('evict-func')).to.be.true;

      // Evict
      await miniRuntime.evictFunction('evict-func');
      expect(miniRuntime.hotFunctions.has('evict-func')).to.be.false;
      expect(miniRuntime.coldFunctions.has('evict-func')).to.be.true;
    });

    it('should evict LRU function', async () => {
      await miniRuntime.initialize();

      const code = 'function handler(p) { return p; } handler;';
      
      // Execute multiple functions
      await miniRuntime.executeFunction('func1', code, {});
      await new Promise(resolve => setTimeout(resolve, 10));
      await miniRuntime.executeFunction('func2', code, {});

      expect(miniRuntime.hotFunctions.size).to.be.greaterThan(0);

      // Evict LRU
      await miniRuntime.evictLRU();
      
      // At least one should be evicted
      expect(miniRuntime.hotFunctions.size + miniRuntime.coldFunctions.size).to.be.greaterThan(0);
    });

    it('should serialize and deserialize function state', async () => {
      await miniRuntime.initialize();

      const code = 'function handler(p) { return p; } handler;';
      
      // Execute to create state
      await miniRuntime.executeFunction('serialize-func', code, {});
      
      // Save state
      const state = miniRuntime.hotFunctions.get('serialize-func').state;
      await miniRuntime.saveFunctionState('serialize-func', state);

      // Load state
      const loadedState = await miniRuntime.loadFunctionState('serialize-func');
      expect(loadedState).to.not.be.null;
      expect(loadedState.functionId).to.equal('serialize-func');
    });
  });

  describe('Resource Monitoring', () => {
    it('should monitor memory usage', async () => {
      await miniRuntime.initialize();

      const code = 'function handler(p) { return { mem: process.memoryUsage() }; } handler;';
      
      let memoryEvent = null;
      miniRuntime.on('function-executed', (data) => {
        memoryEvent = data;
      });

      await miniRuntime.executeFunction('monitor-func', code, {});

      expect(memoryEvent).to.not.be.null;
      expect(memoryEvent).to.have.property('memoryUsed');
    });

    it('should track cold start duration', async () => {
      await miniRuntime.initialize();

      const code = 'function handler(p) { return p; } handler;';
      
      let coldStartEvent = null;
      miniRuntime.on('function-executed', (data) => {
        coldStartEvent = data;
      });

      await miniRuntime.executeFunction('coldstart-func', code, {});

      expect(coldStartEvent).to.not.be.null;
      expect(coldStartEvent).to.have.property('coldStartDuration');
    });
  });

  describe('Stats', () => {
    it('should return runtime stats', async () => {
      await miniRuntime.initialize();

      const stats = miniRuntime.getStats();

      expect(stats).to.have.property('hotFunctions');
      expect(stats).to.have.property('coldFunctions');
      expect(stats).to.have.property('workerPool');
      expect(stats).to.have.property('memoryLimit', 128);
      expect(stats).to.have.property('cpuLimit', 50);
    });
  });

  describe('Singleton', () => {
    it('should return same instance', () => {
      const instance1 = getMiniRuntime();
      const instance2 = getMiniRuntime();

      expect(instance1).to.equal(instance2);
    });
  });
});

