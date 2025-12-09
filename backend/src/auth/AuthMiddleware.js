import { getIdentityStore } from './IdentityStore.js';
import { hasPermission } from './Roles.js';
import { getAuditLogger } from '../audit/AuditLogger.js';
import { enforceAPIPolicy } from '../policy/PolicyEnforcement.js';

/**
 * Authentication middleware for Fastify
 */
export async function authMiddleware(request, reply) {
  // Get session from cookie
  const sessionId = request.cookies?.sessionId;
  
  if (!sessionId) {
    return reply.code(401).send({
      error: 'Unauthorized - No session found'
    });
  }

  const identityStore = getIdentityStore();
  if (!identityStore) {
    return reply.code(500).send({
      error: 'Identity store not initialized'
    });
  }

  const session = identityStore.getSession(sessionId);
  
  if (!session) {
    return reply.code(401).send({
      error: 'Unauthorized - Invalid or expired session'
    });
  }

  // Attach user info to request
  request.user = {
    id: session.userId,
    username: session.username,
    role: session.role,
    tenant: session.tenant
  };

  // Attach tenant-aware storage helpers
  request.tenantStorage = (resourceType) => {
    const { TenantStorage } = require('./TenantIsolation.js');
    const { getStorageManager } = require('../core/storage/StorageManager.js');
    const storageManager = getStorageManager();
    return new TenantStorage(storageManager, session.tenant, resourceType);
  };
}

/**
 * Permission check middleware factory
 */
export function requirePermission(resource, action) {
  return async (request, reply) => {
    if (!request.user) {
      return reply.code(401).send({
        error: 'Unauthorized'
      });
    }

    // Check RBAC permissions first
    const hasAccess = hasPermission(request.user.role, resource, action);
    
    if (!hasAccess) {
      return reply.code(403).send({
        error: 'Forbidden - Insufficient permissions'
      });
    }

    // Then check policy enforcement
    try {
      await enforceAPIPolicy(request, reply);
    } catch (err) {
      // Policy enforcement already sent reply if denied
      if (reply.sent) {
        return;
      }
    }
  };
}

/**
 * Require specific role
 */
export function requireRole(...roles) {
  return async (request, reply) => {
    if (!request.user) {
      return reply.code(401).send({
        error: 'Unauthorized'
      });
    }

    if (!roles.includes(request.user.role)) {
      return reply.code(403).send({
        error: 'Forbidden - Role required: ' + roles.join(', ')
      });
    }
  };
}

/**
 * Optional auth - doesn't fail if no session
 */
export async function optionalAuth(request, reply) {
  const sessionId = request.cookies?.sessionId;
  
  if (sessionId) {
    const identityStore = getIdentityStore();
    if (identityStore) {
      const session = identityStore.getSession(sessionId);
      if (session) {
        request.user = {
          id: session.userId,
          username: session.username,
          role: session.role,
          tenant: session.tenant
        };
      }
    }
  }
}

