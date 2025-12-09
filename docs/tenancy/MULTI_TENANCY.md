# Multi-Tenancy Enhancement

## Overview

Phase 61 introduces advanced multi-tenancy features including enhanced tenant isolation, resource quotas, and per-tenant billing. This enables the platform to support 100+ tenants per instance with proper resource management and billing.

## Features

### 1. Advanced Tenant Isolation

Three isolation levels are supported:

#### Standard Isolation
- Resource isolation (CPU, memory)
- Data isolation (namespace-based)
- No network isolation
- No cross-tenant access

#### Enhanced Isolation
- Resource isolation
- Data isolation
- Network isolation
- Encryption
- No cross-tenant access

#### Strict Isolation
- Resource isolation
- Data isolation
- Network isolation
- Encryption
- Audit logging
- Compliance mode
- No cross-tenant access

### 2. Resource Quotas

Per-tenant quotas for:
- **Storage:** Maximum storage in bytes
- **Compute:** Maximum compute units per month
- **Functions:** Maximum number of functions
- **API Requests:** Maximum API requests per month
- **Bandwidth:** Maximum bandwidth per month

Quotas are:
- Enforced in real-time
- Reset monthly (first of each month)
- Tracked per tenant
- Configurable per tenant

### 3. Per-Tenant Billing

Billing plans:
- **Free:** $0/month, basic limits
- **Pro:** $9/month, increased limits
- **Team:** $49/month per seat, higher limits
- **Enterprise:** Custom pricing, unlimited

Features:
- Usage tracking
- Overage calculation
- Invoice generation
- Billing history
- Cost summaries

## Architecture

### Tenant Manager

The `TenantManager` class manages:
- Tenant lifecycle (create, update, delete)
- Quota tracking and enforcement
- Isolation policies
- Tenant statistics

### Tenant Billing

The `TenantBilling` class manages:
- Billing plan assignment
- Usage cost calculation
- Overage billing
- Invoice generation
- Billing history

### Quota Middleware

The `TenantQuotaMiddleware` enforces quotas:
- Checks quota before request processing
- Consumes quota after successful requests
- Returns 429 (Too Many Requests) when quota exceeded

## API Reference

### Tenant Management

#### Create Tenant

```bash
POST /api/tenants
Content-Type: application/json

{
  "id": "tenant-123",
  "name": "Acme Corp",
  "description": "Acme Corporation tenant",
  "isolationLevel": "enhanced",
  "billingPlan": "pro",
  "quotas": {
    "storage": 5368709120,
    "compute": 10000,
    "functions": 50,
    "apiRequests": 100000,
    "bandwidth": 107374182400
  }
}
```

#### Get Tenant

```bash
GET /api/tenants/:tenantId
```

#### List Tenants

```bash
GET /api/tenants?enabled=true&billingPlan=pro
```

#### Update Tenant

```bash
PUT /api/tenants/:tenantId
Content-Type: application/json

{
  "name": "Updated Name",
  "isolationLevel": "strict"
}
```

#### Delete Tenant

```bash
DELETE /api/tenants/:tenantId
```

### Quota Management

#### Get Quota Usage

```bash
GET /api/tenants/:tenantId/quota
```

**Response:**
```json
{
  "success": true,
  "quota": {
    "tenantId": "tenant-123",
    "usage": {
      "storage": 1073741824,
      "compute": 500,
      "functions": 5,
      "apiRequests": 5000,
      "bandwidth": 5368709120
    },
    "resetAt": "2025-02-01T00:00:00Z"
  }
}
```

#### Get Tenant Statistics

```bash
GET /api/tenants/:tenantId/statistics
```

**Response:**
```json
{
  "success": true,
  "tenant": { ... },
  "quota": { ... },
  "policy": { ... },
  "usage": {
    "storage": {
      "used": 1073741824,
      "limit": 5368709120,
      "percentage": "20.00"
    },
    "compute": {
      "used": 500,
      "limit": 10000,
      "percentage": "5.00"
    }
  }
}
```

### Billing

#### Get Billing Summary

```bash
GET /api/tenants/:tenantId/billing
```

**Response:**
```json
{
  "success": true,
  "tenantId": "tenant-123",
  "plan": "pro",
  "cost": {
    "baseCost": 9,
    "overages": {
      "storage": 0,
      "compute": 0
    },
    "totalOverage": 0,
    "totalCost": 9
  },
  "statistics": { ... }
}
```

#### Generate Invoice

```bash
POST /api/tenants/:tenantId/invoice
Content-Type: application/json

{
  "period": "monthly"
}
```

#### Get Billing History

```bash
GET /api/tenants/:tenantId/billing/history?limit=100
```

## CLI Commands

### Create Tenant

```bash
localcloud tenant create tenant-123 \
  --name "Acme Corp" \
  --description "Acme Corporation" \
  --isolation enhanced \
  --plan pro
```

### List Tenants

```bash
localcloud tenant list
```

### Get Tenant

```bash
localcloud tenant get tenant-123
```

### Get Quota

```bash
localcloud tenant quota tenant-123
```

### Get Billing

```bash
localcloud tenant billing tenant-123
```

## Usage Examples

### Example 1: Create Tenant with Custom Quotas

```javascript
const tenantManager = getTenantManager();
await tenantManager.initialize();

const tenant = await tenantManager.createTenant({
  id: 'acme-corp',
  name: 'Acme Corporation',
  description: 'Enterprise tenant',
  isolationLevel: 'strict',
  billingPlan: 'enterprise',
  quotas: {
    storage: 100 * 1024 * 1024 * 1024, // 100GB
    compute: 100000,
    functions: 500,
    apiRequests: 10000000,
    bandwidth: 1024 * 1024 * 1024 * 1024 // 1TB
  }
});
```

### Example 2: Check Quota Before Operation

```javascript
const check = await tenantManager.checkQuota('acme-corp', 'storage', 1024 * 1024 * 1024); // 1GB

if (check.allowed) {
  // Proceed with operation
  await tenantManager.consumeQuota('acme-corp', 'storage', 1024 * 1024 * 1024);
  // ... perform storage operation
} else {
  throw new Error(`Quota exceeded: ${check.usage} / ${check.limit}`);
}
```

### Example 3: Generate Monthly Invoice

```javascript
const tenantBilling = getTenantBilling();
await tenantBilling.initialize();

const invoice = await tenantBilling.generateInvoice('acme-corp', 'monthly');

console.log(`Invoice: ${invoice.invoiceNumber}`);
console.log(`Total: $${invoice.cost.totalCost}`);
```

### Example 4: Get Tenant Statistics

```javascript
const statistics = await tenantManager.getTenantStatistics('acme-corp');

console.log(`Storage: ${statistics.usage.storage.used} / ${statistics.usage.storage.limit}`);
console.log(`Compute: ${statistics.usage.compute.used} / ${statistics.usage.compute.limit}`);
```

## Best Practices

### 1. Quota Management

- Set realistic quotas based on billing plan
- Monitor quota usage regularly
- Alert users before quota exhaustion
- Reset quotas monthly

### 2. Isolation Levels

- Use **standard** for most tenants
- Use **enhanced** for sensitive data
- Use **strict** for compliance requirements

### 3. Billing

- Track all usage accurately
- Calculate overages correctly
- Generate invoices monthly
- Maintain billing history

### 4. Performance

- Cache quota checks when possible
- Batch quota updates
- Monitor quota enforcement overhead
- Optimize for 100+ tenants

## Troubleshooting

### Issue: Quota Exceeded Errors

**Solution:**
- Check current quota usage
- Increase quota limits if needed
- Wait for monthly reset
- Upgrade billing plan

### Issue: Tenant Not Found

**Solution:**
- Verify tenant ID is correct
- Check tenant exists
- Ensure tenant is enabled

### Issue: Billing Calculation Incorrect

**Solution:**
- Verify usage tracking
- Check billing plan assignment
- Review overage calculations
- Validate invoice generation

## Performance Considerations

### Scaling to 100+ Tenants

- Quota checks are O(1) operations
- Tenant data cached in memory
- Storage operations batched
- Quota resets scheduled monthly

### Resource Usage

- Memory: ~1KB per tenant
- Storage: ~5KB per tenant
- CPU: Minimal overhead for quota checks

## Security Considerations

### Tenant Isolation

- Namespace-based data isolation
- Network isolation (enhanced/strict)
- Encryption for sensitive data
- Audit logging (strict mode)

### Access Control

- Tenant-scoped API access
- Cross-tenant access blocked
- Quota enforcement per tenant
- Billing data isolated

## Additional Resources

- [Tenant Isolation](../auth/TENANT_ISOLATION.md)
- [Billing System](../billing/BILLING.md)
- [API Documentation](../API.md)

---

*Phase 61: Multi-Tenancy Enhancement*  
*Last Updated: 2025-01-01*

