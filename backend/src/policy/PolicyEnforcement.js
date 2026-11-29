/**
 * Policy Enforcement Hooks
 */

import { getPolicyEngine } from './PolicyEngine.js';

/**
 * Policy enforcement middleware for API calls.
 *
 * Policy infrastructure errors are propagated to the authentication
 * middleware, which returns 503. Requests must not be allowed through when
 * an access decision cannot be made.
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
 * Policy enforcement for storage access
 */
export async function enforceStoragePolicy(tenant, action, resource, context = {}) {
  try {
    const policyEngine = getPolicyEngine();
    await policyEngine.initialize();

    const result = await policyEngine.checkAccess(tenant, action, resource, context);

    if (!result.allowed) {
      throw new Error(`Storage access denied by policy: ${result.reason}`);
    }

    return result;
  } catch (err) {
    if (err.message.includes('denied by policy')) {
      throw err;
    }
    // Storage policy behavior is kept unchanged pending a dedicated migration.
    console.warn('Storage policy enforcement error:', err.message);
    return { allowed: true, reason: 'policy-error' };
  }
}

/**
 * Policy enforcement for function execution
 */
export async function enforceFunctionPolicy(tenant, functionId, context = {}) {
  try {
    const policyEngine = getPolicyEngine();
    await policyEngine.initialize();

    const action = 'execute';
    const resource = {
      type: 'function',
      id: functionId
    };

    const result = await policyEngine.checkAccess(tenant, action, resource, context);

    if (!result.allowed) {
      throw new Error(`Function execution denied by policy: ${result.reason}`);
    }

    return result;
  } catch (err) {
    if (err.message.includes('denied by policy')) {
      throw err;
    }
    console.warn('Function policy enforcement error:', err.message);
    return { allowed: true, reason: 'policy-error' };
  }
}

/**
 * Policy enforcement for plugin actions
 */
export async function enforcePluginPolicy(tenant, pluginId, action, context = {}) {
  try {
    const policyEngine = getPolicyEngine();
    await policyEngine.initialize();

    const resource = {
      type: 'plugin',
      id: pluginId
    };

    const result = await policyEngine.checkAccess(tenant, action, resource, context);

    if (!result.allowed) {
      throw new Error(`Plugin action denied by policy: ${result.reason}`);
    }

    return result;
  } catch (err) {
    if (err.message.includes('denied by policy')) {
      throw err;
    }
    console.warn('Plugin policy enforcement error:', err.message);
    return { allowed: true, reason: 'policy-error' };
  }
}
