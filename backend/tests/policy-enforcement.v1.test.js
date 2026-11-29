import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getPolicyEngineMock } = vi.hoisted(() => ({
  getPolicyEngineMock: vi.fn()
}));

vi.mock('../src/policy/PolicyEngine.js', () => ({
  getPolicyEngine: getPolicyEngineMock
}));

import {
  enforceAPIPolicy,
  enforceStoragePolicy,
  enforceFunctionPolicy,
  enforcePluginPolicy
} from '../src/policy/PolicyEnforcement.js';

describe('Policy enforcement failure behavior', () => {
  let engine;

  beforeEach(() => {
    engine = {
      initialize: vi.fn().mockRejectedValue(new Error('policy store unavailable')),
      checkAccess: vi.fn()
    };
    getPolicyEngineMock.mockReturnValue(engine);
  });

  it('does not allow API requests when policy initialization fails', async () => {
    const request = { method: 'GET', url: '/api/private', user: { tenant: 'acme' } };
    const reply = { code: vi.fn().mockReturnThis(), send: vi.fn() };

    await expect(enforceAPIPolicy(request, reply)).rejects.toThrow('policy store unavailable');
  });

  it('does not allow storage access when policy initialization fails', async () => {
    await expect(enforceStoragePolicy('acme', 'read', { type: 'object' }))
      .rejects.toThrow('policy store unavailable');
  });

  it('does not allow function execution when policy initialization fails', async () => {
    await expect(enforceFunctionPolicy('acme', 'function-1'))
      .rejects.toThrow('policy store unavailable');
  });

  it('does not allow plugin actions when policy initialization fails', async () => {
    await expect(enforcePluginPolicy('acme', 'plugin-1', 'run'))
      .rejects.toThrow('policy store unavailable');
  });
});
