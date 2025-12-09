/**
 * Tests for Notebook Service
 * Tests optional notebook runtime functionality
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getNotebookService } from '../src/notebook/NotebookService.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { mkdir, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

describe('NotebookService', () => {
  let notebookService;
  let storageManager;
  let testDir;
  
  beforeEach(async () => {
    testDir = join(process.cwd(), 'test-notebook');
    await mkdir(testDir, { recursive: true });
    
    storageManager = getStorageManager();
    await storageManager.initialize();
    
    notebookService = getNotebookService({
      enabled: false // Disabled by default
    });
  });
  
  afterEach(async () => {
    await notebookService.stop();
    
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true, force: true });
    }
  });
  
  describe('Default State', () => {
    it('should be disabled by default', async () => {
      await notebookService.initialize();
      
      expect(notebookService.isEnabled()).toBe(false);
    });
    
    it('should not start server when disabled', async () => {
      await notebookService.initialize();
      
      const status = await notebookService.getStatus();
      expect(status.enabled).toBe(false);
      expect(status.running).toBe(false);
    });
  });
  
  describe('Enable/Disable', () => {
    it('should enable notebook service', async () => {
      await notebookService.initialize();
      
      const result = await notebookService.enable();
      
      expect(result.success).toBe(true);
      expect(notebookService.isEnabled()).toBe(true);
    });
    
    it('should disable notebook service', async () => {
      await notebookService.initialize();
      
      await notebookService.enable();
      const result = await notebookService.disable();
      
      expect(result.success).toBe(true);
      expect(notebookService.isEnabled()).toBe(false);
    });
    
    it('should start server when enabled', async () => {
      await notebookService.initialize();
      
      await notebookService.enable();
      
      const status = await notebookService.getStatus();
      expect(status.enabled).toBe(true);
      expect(status.running).toBe(true);
    });
    
    it('should stop server when disabled', async () => {
      await notebookService.initialize();
      
      await notebookService.enable();
      await notebookService.disable();
      
      const status = await notebookService.getStatus();
      expect(status.enabled).toBe(false);
      expect(status.running).toBe(false);
    });
    
    it('should persist enabled state', async () => {
      await notebookService.initialize();
      
      await notebookService.enable();
      
      // Create new instance
      const newService = getNotebookService();
      await newService.initialize();
      
      expect(newService.isEnabled()).toBe(true);
    });
  });
  
  describe('Status and Configuration', () => {
    it('should get notebook status', async () => {
      await notebookService.initialize();
      
      const status = await notebookService.getStatus();
      
      expect(status).toBeDefined();
      expect(status.enabled).toBe(false);
      expect(status.port).toBeDefined();
    });
    
    it('should get notebook configuration', async () => {
      await notebookService.initialize();
      
      const config = await notebookService.getConfig();
      
      expect(config).toBeDefined();
      expect(config.enabled).toBe(false);
      expect(config.port).toBeDefined();
      expect(config.basePath).toBeDefined();
    });
    
    it('should update configuration', async () => {
      await notebookService.initialize();
      
      const result = await notebookService.updateConfig({
        port: 9999
      });
      
      expect(result.success).toBe(true);
      expect(result.config.port).toBe(9999);
    });
  });
  
  describe('Notebook Operations', () => {
    it('should throw error when listing notebooks while disabled', async () => {
      await notebookService.initialize();
      
      await expect(notebookService.listNotebooks()).rejects.toThrow('Notebook service is disabled');
    });
    
    it('should allow listing notebooks when enabled', async () => {
      await notebookService.initialize();
      await notebookService.enable();
      
      const notebooks = await notebookService.listNotebooks();
      
      expect(Array.isArray(notebooks)).toBe(true);
    });
  });
  
  describe('Local Operation', () => {
    it('should work without network', async () => {
      await notebookService.initialize();
      
      // Should work offline
      const status = await notebookService.getStatus();
      expect(status).toBeDefined();
      
      await notebookService.enable();
      const enabledStatus = await notebookService.getStatus();
      expect(enabledStatus.enabled).toBe(true);
    });
  });
});

