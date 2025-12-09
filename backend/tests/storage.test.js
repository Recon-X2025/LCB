/**
 * Storage Engine Tests
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { LocalKVEngine } from '../src/core/storage/LocalKVEngine.js';
import { LocalSQLiteEngine } from '../src/core/storage/LocalSQLiteEngine.js';
import { existsSync, rmSync } from 'fs';
import { join } from 'path';

describe('Storage Engines', () => {
  const testDataPath = './test-data';

  beforeEach(() => {
    // Cleanup test data
    if (existsSync(testDataPath)) {
      rmSync(testDataPath, { recursive: true, force: true });
    }
  });

  afterEach(() => {
    // Cleanup after tests
    if (existsSync(testDataPath)) {
      rmSync(testDataPath, { recursive: true, force: true });
    }
  });

  describe('LocalKVEngine', () => {
    it('should initialize storage engine', async () => {
      const engine = new LocalKVEngine();
      await engine.initialize({ basePath: testDataPath });
      
      expect(engine).toBeDefined();
      await engine.close();
    });

    it('should put and get values', async () => {
      const engine = new LocalKVEngine();
      await engine.initialize({ basePath: testDataPath });

      await engine.put('test-key', { value: 'test-value' });
      const result = await engine.get('test-key');

      expect(result).toEqual({ value: 'test-value' });
      await engine.close();
    });

    it('should delete values', async () => {
      const engine = new LocalKVEngine();
      await engine.initialize({ basePath: testDataPath });

      await engine.put('test-key', { value: 'test' });
      const deleted = await engine.delete('test-key');
      const result = await engine.get('test-key');

      expect(deleted).toBe(true);
      expect(result).toBeNull();
      await engine.close();
    });

    it('should list keys with prefix', async () => {
      const engine = new LocalKVEngine();
      await engine.initialize({ basePath: testDataPath });

      await engine.put('prefix:key1', { value: 1 });
      await engine.put('prefix:key2', { value: 2 });
      await engine.put('other:key1', { value: 3 });

      const keys = await engine.list('prefix:');

      expect(keys).toContain('prefix:key1');
      expect(keys).toContain('prefix:key2');
      expect(keys).not.toContain('other:key1');
      await engine.close();
    });
  });

  describe('LocalSQLiteEngine', () => {
    it('should initialize SQLite engine', async () => {
      const engine = new LocalSQLiteEngine();
      await engine.initialize({ dbPath: join(testDataPath, 'test.db') });

      expect(engine).toBeDefined();
      await engine.close();
    });

    it('should put and get values', async () => {
      const engine = new LocalSQLiteEngine();
      await engine.initialize({ dbPath: join(testDataPath, 'test.db') });

      await engine.put('test-key', { value: 'test-value' });
      const result = await engine.get('test-key');

      expect(result).toEqual({ value: 'test-value' });
      await engine.close();
    });

    it('should support batch operations', async () => {
      const engine = new LocalSQLiteEngine();
      await engine.initialize({ dbPath: join(testDataPath, 'test.db') });

      const items = [
        { key: 'batch1', value: { data: 1 } },
        { key: 'batch2', value: { data: 2 } },
      ];

      await engine.batchPut(items);
      const result1 = await engine.get('batch1');
      const result2 = await engine.get('batch2');

      expect(result1).toEqual({ data: 1 });
      expect(result2).toEqual({ data: 2 });
      await engine.close();
    });
  });

  describe('StorageManager', () => {
    it('should initialize with default engine', async () => {
      const manager = getStorageManager();
      await manager.initialize();

      expect(manager.currentEngine).toBeDefined();
      await manager.close();
    });

    it('should swap storage engines', async () => {
      const manager = getStorageManager();
      await manager.initialize();

      // Put data in current engine
      await manager.put('test-key', { value: 'test' });

      // Swap to different engine
      await manager.swapEngine('local-kv', { basePath: testDataPath });

      // Data should be migrated
      const result = await manager.get('test-key');
      expect(result).toEqual({ value: 'test' });

      await manager.close();
    });
  });
});

