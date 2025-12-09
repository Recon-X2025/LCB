/**
 * Tests for Tenant Billing
 * Phase 61: Multi-Tenancy Enhancement
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getTenantBilling, BILLING_PLANS } from '../src/tenancy/TenantBilling.js';
import { getTenantManager } from '../src/tenancy/TenantManager.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { mkdir, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

describe('TenantBilling', () => {
  let tenantBilling;
  let tenantManager;
  let storageManager;
  let testDir;
  
  beforeEach(async () => {
    testDir = join(process.cwd(), 'test-billing');
    await mkdir(testDir, { recursive: true });
    
    storageManager = getStorageManager();
    await storageManager.initialize();
    
    tenantManager = getTenantManager();
    await tenantManager.initialize();
    
    tenantBilling = getTenantBilling();
    await tenantBilling.initialize();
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
  
  describe('Billing Plans', () => {
    it('should get billing plan for tenant', async () => {
      await tenantManager.createTenant({
        id: 'test-billing-1',
        name: 'Test Tenant',
        billingPlan: 'pro'
      });
      
      const plan = await tenantBilling.getBillingPlan('test-billing-1');
      expect(plan).toBeDefined();
      expect(plan.name).toBe('Pro');
      expect(plan.price).toBe(9);
    });
    
    it('should default to free plan', async () => {
      const plan = await tenantBilling.getBillingPlan('non-existent');
      expect(plan).toBeDefined();
      expect(plan.name).toBe('Free');
      expect(plan.price).toBe(0);
    });
  });
  
  describe('Usage Cost Calculation', () => {
    it('should calculate usage cost', async () => {
      await tenantManager.createTenant({
        id: 'test-billing-2',
        name: 'Test Tenant',
        billingPlan: 'pro',
        quotas: {
          storage: 1000,
          compute: 1000
        }
      });
      
      const cost = await tenantBilling.calculateUsageCost('test-billing-2');
      
      expect(cost).toBeDefined();
      expect(cost.plan).toBe('Pro');
      expect(cost.baseCost).toBe(9);
      expect(cost.totalCost).toBeGreaterThanOrEqual(9);
    });
    
    it('should calculate overage costs', async () => {
      await tenantManager.createTenant({
        id: 'test-billing-3',
        name: 'Test Tenant',
        billingPlan: 'pro',
        quotas: {
          storage: 1000
        }
      });
      
      // Consume quota beyond limit
      await tenantManager.consumeQuota('test-billing-3', 'storage', 2000);
      
      const cost = await tenantBilling.calculateUsageCost('test-billing-3');
      
      expect(cost.overages.storage).toBeGreaterThan(0);
      expect(cost.totalOverage).toBeGreaterThan(0);
    });
  });
  
  describe('Billing Events', () => {
    it('should record billing event', async () => {
      await tenantManager.createTenant({
        id: 'test-billing-4',
        name: 'Test Tenant'
      });
      
      const event = await tenantBilling.recordBillingEvent('test-billing-4', {
        type: 'usage',
        amount: 10.50,
        description: 'Test billing event'
      });
      
      expect(event).toBeDefined();
      expect(event.type).toBe('usage');
      expect(event.amount).toBe(10.50);
    });
    
    it('should get billing history', async () => {
      await tenantManager.createTenant({
        id: 'test-billing-5',
        name: 'Test Tenant'
      });
      
      await tenantBilling.recordBillingEvent('test-billing-5', {
        type: 'usage',
        amount: 10,
        description: 'Event 1'
      });
      
      await tenantBilling.recordBillingEvent('test-billing-5', {
        type: 'usage',
        amount: 20,
        description: 'Event 2'
      });
      
      const history = await tenantBilling.getBillingHistory('test-billing-5');
      expect(history.length).toBeGreaterThanOrEqual(2);
    });
  });
  
  describe('Invoice Generation', () => {
    it('should generate invoice', async () => {
      await tenantManager.createTenant({
        id: 'test-billing-6',
        name: 'Test Tenant',
        billingPlan: 'pro'
      });
      
      const invoice = await tenantBilling.generateInvoice('test-billing-6', 'monthly');
      
      expect(invoice).toBeDefined();
      expect(invoice.invoiceNumber).toBeDefined();
      expect(invoice.cost).toBeDefined();
      expect(invoice.period).toBe('monthly');
    });
  });
  
  describe('Billing Summary', () => {
    it('should get billing summary', async () => {
      await tenantManager.createTenant({
        id: 'test-billing-7',
        name: 'Test Tenant',
        billingPlan: 'team'
      });
      
      const summary = await tenantBilling.getBillingSummary('test-billing-7');
      
      expect(summary).toBeDefined();
      expect(summary.plan).toBe('team');
      expect(summary.cost).toBeDefined();
      expect(summary.statistics).toBeDefined();
    });
  });
});

