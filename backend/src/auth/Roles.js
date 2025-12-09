/**
 * Role Definitions and Permissions
 */

export const ROLES = {
  ADMIN: 'admin',
  DEV: 'dev',
  OPS: 'ops',
  READONLY: 'readonly'
};

/**
 * Permissions for each role
 */
export const PERMISSIONS = {
      [ROLES.ADMIN]: {
        // Full access
        '*': ['*'],
        'license': ['read', 'activate', 'validate']
      },
  [ROLES.DEV]: {
    // Development access
    'services': ['get', 'start', 'stop'],
    'functions': ['*'],
    'kv-store': ['*'],
    'queue': ['*'],
    'file-storage': ['*'],
    'event-bus': ['*'],
    'function-runner': ['*'],
    'plugins': ['get', 'enable', 'disable'],
    'secrets': ['*'],
    'containers': ['*'],
    'packages': ['*'],
    'billing': ['*'],
    'automations': ['*'],
    'snapshots': ['*'],
    'compliance': ['*'],
    'alerts': ['*'],
    'traces': ['*'],
    'backup': ['*'],
    'replication': ['*'],
    'audit': ['*']
  },
  [ROLES.OPS]: {
    // Operations access
    'services': ['*'],
    'functions': ['get', 'run'],
    'kv-store': ['get', 'list'],
    'queue': ['get', 'peek', 'size'],
    'file-storage': ['get'],
    'event-bus': ['get', 'subscribe'],
    'cluster': ['get'],
    'storage': ['get'],
    'plugins': ['get'],
    'users': ['get'],
    'secrets': ['get', 'create', 'update', 'delete'],
    'containers': ['get', 'start', 'stop'],
    'packages': ['get', 'install', 'remove'],
    'billing': ['get'],
    'automations': ['get', 'create', 'run', 'update'],
    'snapshots': ['get', 'create', 'restore'],
    'compliance': ['get'],
    'alerts': ['get', 'create', 'update'],
    'traces': ['get'],
    'backup': ['get', 'create', 'restore'],
    'replication': ['get', 'write'],
    'audit': ['get', 'verify']
  },
  [ROLES.READONLY]: {
    // Read-only access
    'services': ['get'],
    'functions': ['get'],
    'kv-store': ['get', 'list'],
    'queue': ['peek', 'size'],
    'file-storage': ['get'],
    'event-bus': ['get', 'subscribe'],
    'cluster': ['get'],
    'storage': ['get'],
    'plugins': ['get'],
    'users': ['get'],
    'secrets': ['get']
  }
};

/**
 * Check if a role has permission for a resource and action
 */
export function hasPermission(role, resource, action) {
  const rolePerms = PERMISSIONS[role];
  if (!rolePerms) {
    return false;
  }

  // Admin has all permissions
  if (role === ROLES.ADMIN) {
    return true;
  }

  // Check wildcard permissions
  if (rolePerms['*'] && rolePerms['*'].includes('*')) {
    return true;
  }

  // Check resource-specific permissions
  const resourcePerms = rolePerms[resource];
  if (!resourcePerms) {
    return false;
  }

  // Check if action is allowed (wildcard or specific)
  return resourcePerms.includes('*') || resourcePerms.includes(action);
}

/**
 * Get all permissions for a role
 */
export function getRolePermissions(role) {
  return PERMISSIONS[role] || {};
}

