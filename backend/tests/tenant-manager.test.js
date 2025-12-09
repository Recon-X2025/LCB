/**
 * Tests for Tenant Manager
 * Phase 61: Multi-Tenancy Enhancement
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getTenantManager } from '../src/tenancy/TenantManager.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { mkdir, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

describe('TenantManager', () => {
  let tenantManager;
  let storageManager;
  let testDir;
  
  beforeEach(async () => {
    testDir = join(process.cwd(), 'test-tenants');
    await mkdir(testDir, { recursive: true });
    
    storageManager = getStorageManager();
    await storageManager.initialize();
    
    tenantManager = getTenantManager();
    await tenantManager.initialize();
  });
  
  afterEach(async () => {
    // Clean up test tenants
    try {
      const tenants = await tenantManager.listTenants();
      for (const tenant of tenants) {
        if (tenant.id.startsWith('test-')) {
          await tenantManager.deleteTenant(tenant.id);
        }
      }
    } catch (err) {
      // Ignore cleanup errors
    }
    
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true, force: true });
    }
  });
  
  describe('Tenant Management', () => {
    it('should create tenant', async () => {
      const tenant = await tenantManager.createTenant({
        id: 'test-tenant-1',
        name: 'Test Tenant 1',
        description: 'Test description'
      });
      
      expect(tenant).toBeDefined();
      expect(tenant.id).toBe('test-tenant-1');
      expect(tenant.name).toBe('Test Tenant 1');
      expect(tenant.enabled).toBe(true);
    });
    
    it('should require tenant ID and name', async () => {
      await expect(tenantManager.createTenant({
        id: 'test-tenant'
      })).rejects.toThrow('Tenant ID and name are required');
    });
    
    it('should get tenant', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-2',
        name: 'Test Tenant 2'
      });
      
      const tenant = await tenantManager.getTenant('test-tenant-2');
      expect(tenant).toBeDefined();
      expect(tenant.id).toBe('test-tenant-2');
    });
    
    it('should list tenants', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-3',
        name: 'Test Tenant 3'
      });
      
      await tenantManager.createTenant({
        id: 'test-tenant-4',
        name: 'Test Tenant 4'
      });
      
      const tenants = await tenantManager.listTenants();
      expect(tenants.length).toBeGreaterThanOrEqual(2);
    });
    
    it('should filter tenants by enabled status', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-5',
        name: 'Test Tenant 5',
        enabled: true
      });
      
      await tenantManager.createTenant({
        id: 'test-tenant-6',
        name: 'Test Tenant 6',
        enabled: false
      });
      
      const enabled = await tenantManager.listTenants({ enabled: true });
      expect(enabled.some(t => t.id === 'test-tenant-5')).toBe(true);
      expect(enabled.some(t => t.id === 'test-tenant-6')).toBe(false);
    });
    
    it('should update tenant', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-7',
        name: 'Test Tenant 7'
      });
      
      const updated = await tenantManager.updateTenant('test-tenant-7', {
        name: 'Updated Name'
      });
      
      expect(updated.name).toBe('Updated Name');
    });
    
    it('should delete tenant', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-8',
        name: 'Test Tenant 8'
      });
      
      await tenantManager.deleteTenant('test-tenant-8');
      
      const tenant = await tenantManager.getTenant('test-tenant-8');
      expect(tenant).toBeNull();
    });
  });
  
  describe('Quota Management', () => {
    it('should initialize quota for new tenant', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-quota-1',
        name: 'Test Tenant'
      });
      
      const quota = await tenantManager.getQuotaUsage('test-tenant-quota-1');
      expect(quota).toBeDefined();
      expect(quota.usage.storage).toBe(0);
    });
    
    it('should check quota', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-quota-2',
        name: 'Test Tenant',
        quotas: {
          storage: 1000
        }
      });
      
      const check = await tenantManager.checkQuota('test-tenant-quota-2', 'storage', 500);
      expect(check.allowed).toBe(true);
      expect(check.remaining).toBe(1000);
    });
    
    it('should reject quota exceeding limit', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-quota-3',
        name: 'Test Tenant',
        quotas: {
          storage: 1000
        }
      });
      
      const check = await tenantManager.checkQuota('test-tenant-quota-3', 'storage', 1500);
      expect(check.allowed).toBe(false);
    });
    
    it('should consume quota', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-quota-4',
        name: 'Test Tenant',
        quotas: {
          storage: 1000
        }
      });
      
      await tenantManager.consumeQuota('test-tenant-quota-4', 'storage', 500);
      
      const quota = await tenantManager.getQuotaUsage('test-tenant-quota-4');
      expect(quota.usage.storage).toBe(500);
    });
    
    it('should throw error when consuming quota exceeding limit', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-quota-5',
        name: 'Test Tenant',
        quotas: {
          storage: 1000
        }
      });
      
      await expect(
        tenantManager.consumeQuota('test-tenant-quota-5', 'storage', 1500)
      ).rejects.toThrow('Quota exceeded');
    });
  });
  
  describe('Isolation Policies', () => {
    it('should set isolation policy', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-iso-1',
        name: 'Test Tenant',
        isolationLevel: 'enhanced'
      });
      
      const policy = await tenantManager.getIsolationPolicy('test-tenant-iso-1');
      expect(policy).toBeDefined();
      expect(policy.level).toBe('enhanced');
      expect(policy.networkIsolation).toBe(true);
    });
    
    it('should support different isolation levels', async () => {
      const levels = ['standard', 'enhanced', 'strict'];
      
      for (const level of levels) {
        const tenantId = `test-tenant-iso-${level}`;
        await tenantManager.createTenant({
          id: tenantId,
          name: `Test Tenant ${level}`,
          isolationLevel: level
        });
        
        const policy = await tenantManager.getIsolationPolicy(tenantId);
        expect(policy.level).toBe(level);
      }
    });
  });
  
  describe('Tenant Statistics', () => {
    it('should get tenant statistics', async () => {
      await tenantManager.createTenant({
        id: 'test-tenant-stats-1',
        name: 'Test Tenant',
        quotas: {
          storage: 1000,
          compute: 1000
        }
      });
      
      await tenantManager.consumeQuota('test-tenant-stats-1', 'storage', 500);
      
      const stats = await tenantManager.getTenantStatistics('test-tenant-stats-1');
      
      expect(stats).toBeDefined();
      expect(stats.tenant).toBeDefined();
      expect(stats.quota).toBeDefined();
      expect(stats.usage.storage.used).toBe(500);
      expect(stats.usage.storage.limit).toBe(1000);
    });
  });
  
  describe('Support 100+ Tenants', () => {
    it('should support 100+ tenants per instance', async () => {
      // Create 100 tenants
      for (let i = 0; i < 100; i++) {
        await tenantManager.createTenant({
          id: `test-scale-${i}`,
          name: `Test Tenant ${i}`
        });
      }
      
      const tenants = await tenantManager.listTenants();
      expect(tenants.length).toBeGreaterThanOrEqual(100);
    });
  });
});

