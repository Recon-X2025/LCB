/**
 * Tenant Isolation - Namespace-based tenant separation
 */

/**
 * Get tenant namespace prefix
 */
export function getTenantNamespace(tenant, resourceType) {
  return `${tenant}.${resourceType}`;
}

/**
 * Add tenant prefix to key
 */
export function addTenantPrefix(key, tenant, resourceType) {
  const prefix = getTenantNamespace(tenant, resourceType);
  return `${prefix}.${key}`;
}

/**
 * Remove tenant prefix from key
 */
export function removeTenantPrefix(key, tenant, resourceType) {
  const prefix = getTenantNamespace(tenant, resourceType);
  if (key.startsWith(prefix + '.')) {
    return key.slice(prefix.length + 1);
  }
  return key;
}

/**
 * Check if key belongs to tenant
 */
export function isTenantKey(key, tenant, resourceType) {
  const prefix = getTenantNamespace(tenant, resourceType);
  return key.startsWith(prefix + '.');
}

/**
 * Filter keys by tenant
 */
export function filterKeysByTenant(keys, tenant, resourceType) {
  const prefix = getTenantNamespace(tenant, resourceType);
  return keys
    .filter(key => key.startsWith(prefix + '.'))
    .map(key => removeTenantPrefix(key, tenant, resourceType));
}

/**
 * Tenant-aware storage wrapper
 */
export class TenantStorage {
  constructor(baseStorage, tenant, resourceType) {
    this.baseStorage = baseStorage;
    this.tenant = tenant;
    this.resourceType = resourceType;
  }

  async put(key, value) {
    const tenantKey = addTenantPrefix(key, this.tenant, this.resourceType);
    return this.baseStorage.put(tenantKey, value);
  }

  async get(key) {
    const tenantKey = addTenantPrefix(key, this.tenant, this.resourceType);
    return this.baseStorage.get(tenantKey);
  }

  async delete(key) {
    const tenantKey = addTenantPrefix(key, this.tenant, this.resourceType);
    return this.baseStorage.delete(tenantKey);
  }

  async list(prefix = '') {
    const keys = await this.baseStorage.list();
    const tenantKeys = filterKeysByTenant(keys, this.tenant, this.resourceType);
    
    if (!prefix) {
      return tenantKeys;
    }
    
    return tenantKeys.filter(key => key.startsWith(prefix));
  }

  async has(key) {
    const tenantKey = addTenantPrefix(key, this.tenant, this.resourceType);
    return this.baseStorage.has(tenantKey);
  }
}

