/**
 * Tests for Erasure Service
 * Tests data erasure workflow and reliability
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getErasureService } from '../src/compliance/ErasureService.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { mkdir, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

describe('ErasureService', () => {
  let erasureService;
  let storageManager;
  let testDir;
  
  beforeEach(async () => {
    testDir = join(process.cwd(), 'test-erasure');
    await mkdir(testDir, { recursive: true });
    
    storageManager = getStorageManager();
    await storageManager.initialize();
    
    erasureService = getErasureService();
    await erasureService.initialize();
    
    // Create test data
    await storageManager.put('user:test-user-1:profile', { name: 'User 1' });
    await storageManager.put('user:test-user-1:settings', { theme: 'dark' });
    await storageManager.put('user:test-user-2:profile', { name: 'User 2' });
    await storageManager.put('kv:test-key-1', { data: 'value1' });
    await storageManager.put('kv:test-key-2', { data: 'value2' });
  });
  
  afterEach(async () => {
    // Clean up test data
    try {
      await storageManager.delete('user:test-user-1:profile');
      await storageManager.delete('user:test-user-1:settings');
      await storageManager.delete('user:test-user-2:profile');
      await storageManager.delete('kv:test-key-1');
      await storageManager.delete('kv:test-key-2');
    } catch (err) {
      // Ignore cleanup errors
    }
    
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true, force: true });
    }
  });
  
  describe('Erasure by Pattern', () => {
    it('should erase data by pattern', async () => {
      const result = await erasureService.eraseByPattern('kv:test-key-*', {
        confirm: true
      });
      
      expect(result.erased).toBeGreaterThan(0);
      expect(result.dryRun).toBe(false);
      
      // Verify erasure
      const verification = await erasureService.verifyErasure('kv:test-key-*');
      expect(verification.verified).toBe(true);
    });
    
    it('should support dry run', async () => {
      const result = await erasureService.eraseByPattern('kv:test-key-*', {
        dryRun: true
      });
      
      expect(result.dryRun).toBe(true);
      expect(result.count).toBeGreaterThan(0);
      
      // Verify data still exists
      const key1 = await storageManager.get('kv:test-key-1');
      expect(key1).toBeDefined();
    });
    
    it('should filter by resource type', async () => {
      const result = await erasureService.eraseByPattern('user:*', {
        resourceType: 'user',
        confirm: true
      });
      
      expect(result.erased).toBeGreaterThan(0);
      
      // Verify user data erased
      const profile = await storageManager.get('user:test-user-1:profile');
      expect(profile).toBeNull();
    });
  });
  
  describe('Erasure by User ID', () => {
    it('should erase all user data', async () => {
      const result = await erasureService.eraseByUserId('test-user-1', {
        confirm: true
      });
      
      expect(result.erased).toBeGreaterThan(0);
      expect(result.userId).toBe('test-user-1');
      
      // Verify user data erased
      const profile = await storageManager.get('user:test-user-1:profile');
      const settings = await storageManager.get('user:test-user-1:settings');
      
      expect(profile).toBeNull();
      expect(settings).toBeNull();
      
      // Verify other user data still exists
      const otherProfile = await storageManager.get('user:test-user-2:profile');
      expect(otherProfile).toBeDefined();
    });
    
    it('should support dry run for user erasure', async () => {
      const result = await erasureService.eraseByUserId('test-user-1', {
        dryRun: true
      });
      
      expect(result.dryRun).toBe(true);
      expect(result.count).toBeGreaterThan(0);
      
      // Verify data still exists
      const profile = await storageManager.get('user:test-user-1:profile');
      expect(profile).toBeDefined();
    });
  });
  
  describe('Erasure by Tenant', () => {
    it('should erase all tenant data', async () => {
      // Create tenant data
      await storageManager.put('tenant:test-tenant:config', { setting: 'value' });
      await storageManager.put('tenant:test-tenant:data', { data: 'value' });
      
      const result = await erasureService.eraseByTenant('test-tenant', {
        confirm: true
      });
      
      expect(result.erased).toBeGreaterThan(0);
      expect(result.tenant).toBe('test-tenant');
      
      // Verify tenant data erased
      const config = await storageManager.get('tenant:test-tenant:config');
      expect(config).toBeNull();
    });
  });
  
  describe('Erasure by Resource Type', () => {
    it('should erase by resource type', async () => {
      const result = await erasureService.eraseByResourceType('kv', {
        confirm: true
      });
      
      expect(result.erased).toBeGreaterThan(0);
      expect(result.resourceType).toBe('kv');
      
      // Verify data erased
      const key1 = await storageManager.get('kv:test-key-1');
      expect(key1).toBeNull();
    });
    
    it('should filter by age', async () => {
      // Create old data
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 10);
      
      await storageManager.put('kv:old-key', {
        data: 'old',
        createdAt: oldDate.toISOString()
      });
      
      // Create new data
      await storageManager.put('kv:new-key', {
        data: 'new',
        createdAt: new Date().toISOString()
      });
      
      const result = await erasureService.eraseByResourceType('kv', {
        age: 7, // Only erase items older than 7 days
        confirm: true
      });
      
      // Old key should be erased
      const oldKey = await storageManager.get('kv:old-key');
      expect(oldKey).toBeNull();
      
      // New key should remain
      const newKey = await storageManager.get('kv:new-key');
      expect(newKey).toBeDefined();
    });
  });
  
  describe('Erasure Verification', () => {
    it('should verify successful erasure', async () => {
      // Erase data
      await erasureService.eraseByPattern('kv:test-key-*', {
        confirm: true
      });
      
      // Verify erasure
      const verification = await erasureService.verifyErasure('kv:test-key-*');
      
      expect(verification.verified).toBe(true);
      expect(verification.count).toBe(0);
    });
    
    it('should detect incomplete erasure', async () => {
      // Erase some data
      await storageManager.delete('kv:test-key-1');
      
      // Verify erasure (should detect remaining keys)
      const verification = await erasureService.verifyErasure('kv:test-key-*');
      
      expect(verification.verified).toBe(false);
      expect(verification.count).toBeGreaterThan(0);
    });
  });
  
  describe('Erasure Reliability', () => {
    it('should reliably remove all target data', async () => {
      // Create multiple test keys
      const keys = [];
      for (let i = 1; i <= 10; i++) {
        const key = `test:batch-${i}`;
        await storageManager.put(key, { value: i });
        keys.push(key);
      }
      
      // Erase all
      const result = await erasureService.eraseByPattern('test:batch-*', {
        confirm: true
      });
      
      expect(result.erased).toBe(10);
      expect(result.failed).toBe(0);
      
      // Verify all erased
      for (const key of keys) {
        const value = await storageManager.get(key);
        expect(value).toBeNull();
      }
    });
    
    it('should handle errors gracefully', async () => {
      // Erase with invalid pattern (should not throw)
      const result = await erasureService.eraseByPattern('non-existent:*', {
        confirm: true
      });
      
      expect(result.erased).toBe(0);
      expect(result.failed).toBe(0);
    });
    
    it('should require confirmation for actual erasure', async () => {
      await expect(
        erasureService.eraseByPattern('kv:test-key-*', {
          confirm: false
        })
      ).rejects.toThrow('Erasure requires confirmation');
    });
  });
  
  describe('Erasure Workflow', () => {
    it('should complete full erasure workflow', async () => {
      // Step 1: Dry run
      const dryRun = await erasureService.eraseByPattern('user:test-user-1:*', {
        dryRun: true
      });
      
      expect(dryRun.dryRun).toBe(true);
      expect(dryRun.count).toBeGreaterThan(0);
      
      // Step 2: Actual erasure
      const result = await erasureService.eraseByPattern('user:test-user-1:*', {
        confirm: true
      });
      
      expect(result.erased).toBeGreaterThan(0);
      expect(result.dryRun).toBe(false);
      
      // Step 3: Verify
      const verification = await erasureService.verifyErasure('user:test-user-1:*');
      expect(verification.verified).toBe(true);
    });
    
    it('should erase user data completely', async () => {
      // Create comprehensive user data
      await storageManager.put('user:complete-user:profile', { name: 'Test' });
      await storageManager.put('user:complete-user:settings', { theme: 'dark' });
      await storageManager.put('kv:user:complete-user:data', { data: 'value' });
      
      // Erase user
      const result = await erasureService.eraseByUserId('complete-user', {
        confirm: true
      });
      
      expect(result.erased).toBeGreaterThan(0);
      
      // Verify all user data erased
      const profile = await storageManager.get('user:complete-user:profile');
      const settings = await storageManager.get('user:complete-user:settings');
      const data = await storageManager.get('kv:user:complete-user:data');
      
      expect(profile).toBeNull();
      expect(settings).toBeNull();
      expect(data).toBeNull();
    });
  });
});

