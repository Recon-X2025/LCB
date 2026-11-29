/**
 * Policy Enforcement Hooks
 */

import { getPolicyEngine } from './PolicyEngine.js';

/**
 * API policy enforcement. Errors propagate to AuthMiddleware, which returns 503.
 */
export async function enforceAPIPolicy(request, reply) {
  const policyEngine = getPolicyEngine();
  await policyEngine.initialize();

  const tenant = request.user?.tenant || 'default';
  const action = `${request.method.toLowerCase()}:${request.url.split('?')[0]}`;
  const resource = {
    type: 'api',
    path: request.url,
    method: request.method
  };

  const context = {
    user: request.user,
    request: {
      headers: request.headers,
      query: request.query,
      body: request.body
    }
  };

  const result = await policyEngine.checkAccess(tenant, action, resource, context);

  if (!result.allowed) {
    return reply.code(403).send({
      error: 'Access denied by policy',
      reason: result.reason,
      policy: result.policy
    });
  }

  request.policyResult = result;
}

/**
 * Storage, function and plugin policy checks fail closed. Infrastructure errors
 * are never converted into an implicit allow.
 */
export async function enforceStoragePolicy(tenant, action, resource, context = {}) {
  const policyEngine = getPolicyEngine();
  await policyEngine.initialize();
  const result = await policyEngine.checkAccess(tenant, action, resource, context);

  if (!result.allowed) {
    throw new Error(`Storage access denied by policy: ${result.reason}`);
  }

  return result;
}

export async function enforceFunctionPolicy(tenant, functionId, context = {}) {
  const policyEngine = getPolicyEngine();
  await policyEngine.initialize();

  const result = await policyEngine.checkAccess(
    tenant,
    'execute',
    { type: 'function', id: functionId },
    context
  );

  if (!result.allowed) {
    throw new Error(`Function execution denied by policy: ${result.reason}`);
  }

  return result;
}

export async function enforcePluginPolicy(tenant, pluginId, action, context = {}) {
  const policyEngine = getPolicyEngine();
  await policyEngine.initialize();

  const result = await policyEngine.checkAccess(
    tenant,
    action,
    { type: 'plugin', id: pluginId },
    context
  );

  if (!result.allowed) {
    throw new Error(`Plugin action denied by policy: ${result.reason}`);
  }

  return result;
}
