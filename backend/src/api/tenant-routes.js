/**
 * Tenant API Routes
 * Phase 61: Multi-Tenancy Enhancement
 */

import { getTenantManager } from '../tenancy/TenantManager.js';
import { getTenantBilling } from '../tenancy/TenantBilling.js';
import { authMiddleware, requirePermission } from '../auth/AuthMiddleware.js';
import { tenantQuotaMiddleware } from '../tenancy/TenantQuotaMiddleware.js';

export function registerTenantRoutes(fastify) {
  const tenantManager = getTenantManager();
  const tenantBilling = getTenantBilling();
  
  tenantManager.initialize().catch(err => {
    console.error('Failed to initialize tenant manager:', err);
  });
  
  tenantBilling.initialize().catch(err => {
    console.error('Failed to initialize tenant billing:', err);
  });
  
  // Create tenant
  fastify.post('/api/tenants', {
    preHandler: [authMiddleware, requirePermission('tenants', 'write')]
  }, async (request, reply) => {
    try {
      const tenant = await tenantManager.createTenant(request.body);
      
      return {
        success: true,
        tenant
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get tenant
  fastify.get('/api/tenants/:tenantId', {
    preHandler: [authMiddleware, requirePermission('tenants', 'read')]
  }, async (request, reply) => {
    try {
      const { tenantId } = request.params;
      const tenant = await tenantManager.getTenant(tenantId);
      
      if (!tenant) {
        return reply.code(404).send({
          success: false,
          error: `Tenant ${tenantId} not found`
        });
      }
      
      return {
        success: true,
        tenant
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // List tenants
  fastify.get('/api/tenants', {
    preHandler: [authMiddleware, requirePermission('tenants', 'read')]
  }, async (request, reply) => {
    try {
      const filters = {
        enabled: request.query.enabled === 'true' ? true : 
                 request.query.enabled === 'false' ? false : undefined,
        billingPlan: request.query.billingPlan
      };
      
      const tenants = await tenantManager.listTenants(filters);
      
      return {
        success: true,
        tenants,
        count: tenants.length
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Update tenant
  fastify.put('/api/tenants/:tenantId', {
    preHandler: [authMiddleware, requirePermission('tenants', 'write')]
  }, async (request, reply) => {
    try {
      const { tenantId } = request.params;
      const tenant = await tenantManager.updateTenant(tenantId, request.body);
      
      return {
        success: true,
        tenant
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Delete tenant
  fastify.delete('/api/tenants/:tenantId', {
    preHandler: [authMiddleware, requirePermission('tenants', 'delete')]
  }, async (request, reply) => {
    try {
      const { tenantId } = request.params;
      const tenant = await tenantManager.deleteTenant(tenantId);
      
      return {
        success: true,
        tenant
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get quota usage
  fastify.get('/api/tenants/:tenantId/quota', {
    preHandler: [authMiddleware, requirePermission('tenants', 'read')]
  }, async (request, reply) => {
    try {
      const { tenantId } = request.params;
      const quota = await tenantManager.getQuotaUsage(tenantId);
      
      return {
        success: true,
        quota
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get tenant statistics
  fastify.get('/api/tenants/:tenantId/statistics', {
    preHandler: [authMiddleware, requirePermission('tenants', 'read')]
  }, async (request, reply) => {
    try {
      const { tenantId } = request.params;
      const statistics = await tenantManager.getTenantStatistics(tenantId);
      
      return {
        success: true,
        ...statistics
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get billing summary
  fastify.get('/api/tenants/:tenantId/billing', {
    preHandler: [authMiddleware, requirePermission('tenants', 'read')]
  }, async (request, reply) => {
    try {
      const { tenantId } = request.params;
      const summary = await tenantBilling.getBillingSummary(tenantId);
      
      return {
        success: true,
        ...summary
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Generate invoice
  fastify.post('/api/tenants/:tenantId/invoice', {
    preHandler: [authMiddleware, requirePermission('tenants', 'write')]
  }, async (request, reply) => {
    try {
      const { tenantId } = request.params;
      const { period = 'monthly' } = request.body;
      
      const invoice = await tenantBilling.generateInvoice(tenantId, period);
      
      return {
        success: true,
        invoice
      };
    } catch (err) {
      return reply.code(400).send({
        success: false,
        error: err.message
      });
    }
  });
  
  // Get billing history
  fastify.get('/api/tenants/:tenantId/billing/history', {
    preHandler: [authMiddleware, requirePermission('tenants', 'read')]
  }, async (request, reply) => {
    try {
      const { tenantId } = request.params;
      const limit = parseInt(request.query.limit) || 100;
      
      const history = await tenantBilling.getBillingHistory(tenantId, limit);
      
      return {
        success: true,
        history,
        count: history.length
      };
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });
  
  console.log('✓ Tenant routes registered');
}

