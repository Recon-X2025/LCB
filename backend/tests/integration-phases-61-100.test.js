/**
 * Integration Tests for Phases 61-100
 * Tests cross-phase integration and end-to-end workflows
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { getTenantManager } from '../src/tenancy/TenantManager.js';
import { getHAManager } from '../src/ha/HighAvailabilityManager.js';
import { getPerformanceMonitor } from '../src/monitoring/PerformanceMonitor.js';
import { getBackupManager } from '../src/backup/BackupManager.js';
import { getBetaProgram } from '../src/beta/BetaProgram.js';
import { mkdir, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

describe('Phases 61-100 Integration', () => {
  let storageManager;
  let testDir;
  
  beforeEach(async () => {
    testDir = join(process.cwd(), 'test-integration');
    await mkdir(testDir, { recursive: true });
    
    storageManager = getStorageManager();
    await storageManager.initialize();
  });
  
  afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true, force: true });
    }
  });
  
  describe('Year 1 Integration', () => {
    it('should integrate tenant management with HA', async () => {
      const tenantManager = getTenantManager();
      await tenantManager.initialize();
      
      const haManager = getHAManager();
      await haManager.initialize();
      
      // Create tenant
      const tenant = await tenantManager.createTenant({
        id: 'test-ha-tenant',
        name: 'Test HA Tenant'
      });
      
      expect(tenant).toBeDefined();
      
      // Check HA status
      const haStatus = await haManager.getStatus();
      expect(haStatus).toBeDefined();
    });
    
    it('should integrate performance monitoring with tenant quotas', async () => {
      const tenantManager = getTenantManager();
      await tenantManager.initialize();
      
      const perfMonitor = getPerformanceMonitor();
      await perfMonitor.initialize();
      
      // Create tenant
      await tenantManager.createTenant({
        id: 'test-perf-tenant',
        name: 'Test Perf Tenant'
      });
      
      // Record API request
      perfMonitor.recordAPIRequest(50, true);
      
      // Check quota
      const check = await tenantManager.checkQuota('test-perf-tenant', 'apiRequests', 1);
      expect(check.allowed).toBe(true);
    });
    
    it('should integrate backup with tenant data', async () => {
      const tenantManager = getTenantManager();
      await tenantManager.initialize();
      
      const backupManager = getBackupManager();
      await backupManager.initialize();
      
      // Create tenant
      await tenantManager.createTenant({
        id: 'test-backup-tenant',
        name: 'Test Backup Tenant'
      });
      
      // Create backup
      const backup = await backupManager.createBackup({
        name: 'Test Backup'
      });
      
      expect(backup).toBeDefined();
      expect(backup.status).toBe('completed');
    });
    
    it('should integrate beta program with tenant system', async () => {
      const tenantManager = getTenantManager();
      await tenantManager.initialize();
      
      const betaProgram = getBetaProgram();
      await betaProgram.initialize();
      
      // Register beta user
      const user = await betaProgram.registerBetaUser({
        userId: 'beta-user-1',
        email: 'beta@test.com',
        name: 'Beta User'
      });
      
      expect(user).toBeDefined();
      
      // Create tenant for beta user
      const tenant = await tenantManager.createTenant({
        id: `tenant-${user.userId}`,
        name: 'Beta User Tenant'
      });
      
      expect(tenant).toBeDefined();
    });
  });
  
  describe('Cross-Phase Integration', () => {
    it('should support end-to-end workflow', async () => {
      // Phase 61: Create tenant
      const tenantManager = getTenantManager();
      await tenantManager.initialize();
      const tenant = await tenantManager.createTenant({
        id: 'e2e-tenant',
        name: 'E2E Test Tenant'
      });
      
      // Phase 62: Check HA
      const haManager = getHAManager();
      await haManager.initialize();
      const haStatus = await haManager.getStatus();
      
      // Phase 63: Monitor performance
      const perfMonitor = getPerformanceMonitor();
      await perfMonitor.initialize();
      perfMonitor.recordAPIRequest(100, true);
      
      // Phase 65: Create backup
      const backupManager = getBackupManager();
      await backupManager.initialize();
      const backup = await backupManager.createBackup({ name: 'E2E Backup' });
      
      expect(tenant).toBeDefined();
      expect(haStatus).toBeDefined();
      expect(backup).toBeDefined();
    });
  });
});

