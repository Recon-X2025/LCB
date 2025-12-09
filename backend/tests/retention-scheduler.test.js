/**
 * Tests for Retention Scheduler
 * Tests retention policy scheduling and execution
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getRetentionScheduler } from '../src/compliance/RetentionScheduler.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { mkdir, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

describe('RetentionScheduler', () => {
  let scheduler;
  let storageManager;
  let testDir;
  
  beforeEach(async () => {
    testDir = join(process.cwd(), 'test-retention');
    await mkdir(testDir, { recursive: true });
    
    storageManager = getStorageManager();
    await storageManager.initialize();
    
    scheduler = getRetentionScheduler({
      scheduleInterval: 1000 // 1 second for faster tests
    });
    await scheduler.initialize();
  });
  
  afterEach(async () => {
    await scheduler.stop();
    
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true, force: true });
    }
  });
  
  describe('Retention Policy Management', () => {
    it('should create retention policy', async () => {
      const policy = await scheduler.createRetentionPolicy({
        name: 'test-policy',
        resourceType: 'kv',
        retentionDays: 30
      });
      
      expect(policy).toBeDefined();
      expect(policy.id).toBeDefined();
      expect(policy.name).toBe('test-policy');
      expect(policy.retentionDays).toBe(30);
    });
    
    it('should require name, resourceType, and retentionDays', async () => {
      await expect(scheduler.createRetentionPolicy({
        name: 'test'
      })).rejects.toThrow();
    });
    
    it('should get retention policy', async () => {
      const policy = await scheduler.createRetentionPolicy({
        name: 'test-policy',
        resourceType: 'kv',
        retentionDays: 30
      });
      
      const retrieved = await scheduler.getRetentionPolicy(policy.id);
      expect(retrieved).toBeDefined();
      expect(retrieved.id).toBe(policy.id);
    });
    
    it('should list retention policies', async () => {
      await scheduler.createRetentionPolicy({
        name: 'policy-1',
        resourceType: 'kv',
        retentionDays: 30
      });
      
      await scheduler.createRetentionPolicy({
        name: 'policy-2',
        resourceType: 'queue',
        retentionDays: 60
      });
      
      const policies = await scheduler.listRetentionPolicies();
      expect(policies.length).toBeGreaterThanOrEqual(2);
    });
    
    it('should filter policies by resource type', async () => {
      await scheduler.createRetentionPolicy({
        name: 'kv-policy',
        resourceType: 'kv',
        retentionDays: 30
      });
      
      await scheduler.createRetentionPolicy({
        name: 'queue-policy',
        resourceType: 'queue',
        retentionDays: 60
      });
      
      const kvPolicies = await scheduler.listRetentionPolicies({
        resourceType: 'kv'
      });
      
      expect(kvPolicies.length).toBe(1);
      expect(kvPolicies[0].resourceType).toBe('kv');
    });
    
    it('should update retention policy', async () => {
      const policy = await scheduler.createRetentionPolicy({
        name: 'test-policy',
        resourceType: 'kv',
        retentionDays: 30
      });
      
      const updated = await scheduler.updateRetentionPolicy(policy.id, {
        retentionDays: 60
      });
      
      expect(updated.retentionDays).toBe(60);
    });
    
    it('should delete retention policy', async () => {
      const policy = await scheduler.createRetentionPolicy({
        name: 'test-policy',
        resourceType: 'kv',
        retentionDays: 30
      });
      
      await scheduler.deleteRetentionPolicy(policy.id);
      
      const retrieved = await scheduler.getRetentionPolicy(policy.id);
      expect(retrieved).toBeNull();
    });
  });
  
  describe('Retention Policy Execution', () => {
    it('should find items to purge', async () => {
      // Create old data
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 35); // 35 days old
      
      await storageManager.put('kv:old-item', {
        data: 'old',
        createdAt: oldDate.toISOString()
      });
      
      // Create new data
      await storageManager.put('kv:new-item', {
        data: 'new',
        createdAt: new Date().toISOString()
      });
      
      const policy = await scheduler.createRetentionPolicy({
        name: 'test-policy',
        resourceType: 'kv',
        retentionDays: 30
      });
      
      const items = await scheduler.findItemsToPurge(policy);
      
      expect(items.length).toBeGreaterThan(0);
      expect(items.some(item => item.key === 'kv:old-item')).toBe(true);
      expect(items.some(item => item.key === 'kv:new-item')).toBe(false);
    });
    
    it('should execute retention policy', async () => {
      // Create old data
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 35);
      
      await storageManager.put('kv:old-item-1', {
        data: 'old1',
        createdAt: oldDate.toISOString()
      });
      
      await storageManager.put('kv:old-item-2', {
        data: 'old2',
        createdAt: oldDate.toISOString()
      });
      
      const policy = await scheduler.createRetentionPolicy({
        name: 'test-policy',
        resourceType: 'kv',
        retentionDays: 30
      });
      
      const result = await scheduler.executeRetentionPolicy(policy);
      
      expect(result.purged).toBeGreaterThan(0);
      
      // Verify items purged
      const item1 = await storageManager.get('kv:old-item-1');
      const item2 = await storageManager.get('kv:old-item-2');
      
      expect(item1).toBeNull();
      expect(item2).toBeNull();
    });
    
    it('should support dry run', async () => {
      // Create old data
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 35);
      
      await storageManager.put('kv:old-item', {
        data: 'old',
        createdAt: oldDate.toISOString()
      });
      
      const policy = await scheduler.createRetentionPolicy({
        name: 'test-policy',
        resourceType: 'kv',
        retentionDays: 30
      });
      
      const result = await scheduler.runPolicy(policy.id, true);
      
      expect(result.dryRun).toBe(true);
      expect(result.itemsToPurge).toBeGreaterThan(0);
      
      // Verify item still exists
      const item = await storageManager.get('kv:old-item');
      expect(item).toBeDefined();
    });
  });
  
  describe('Schedule Calculation', () => {
    it('should calculate next run for daily schedule', async () => {
      const policy = await scheduler.createRetentionPolicy({
        name: 'daily-policy',
        resourceType: 'kv',
        retentionDays: 30,
        schedule: {
          type: 'daily',
          time: '02:00'
        }
      });
      
      expect(policy.nextRun).toBeDefined();
      const nextRun = new Date(policy.nextRun);
      expect(nextRun.getHours()).toBe(2);
    });
    
    it('should calculate next run for weekly schedule', async () => {
      const policy = await scheduler.createRetentionPolicy({
        name: 'weekly-policy',
        resourceType: 'kv',
        retentionDays: 30,
        schedule: {
          type: 'weekly',
          dayOfWeek: 0, // Sunday
          time: '03:00'
        }
      });
      
      expect(policy.nextRun).toBeDefined();
    });
  });
});

