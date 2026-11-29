import { describe, expect, it, vi } from 'vitest';
import { PolicyEngine } from '../src/policy/PolicyEngine.js';

describe('PolicyEngine Internal V1 access checks', () => {
  it('allows access when a tenant has no assigned policies', async () => {
    const storageManager = {
      get: vi.fn().mockResolvedValue(null)
    };
    const engine = new PolicyEngine();
    engine.storageManager = storageManager;
    engine.initialized = true;

    const result = await engine.checkAccess('acme', 'get:/health', {
      type: 'api',
      path: '/health'
    }, { user: { role: 'admin' } });

    expect(result).toMatchObject({ allowed: true, reason: 'no-policies' });
    expect(storageManager.get).toHaveBeenCalledWith('policy:tenant:acme');
  });

  it('loads assigned policy source and evaluates it before allowing access', async () => {
    const storageManager = {
      get: vi.fn(async (key) => {
        if (key === 'policy:tenant:acme') {
          return ['admin-only'];
        }
        if (key === 'policy:admin-only') {
          return {
            id: 'admin-only',
            source: 'package policy\nallow = true {\n input.user.role == "admin"\n}'
          };
        }
        return null;
      })
    };
    const engine = new PolicyEngine();
    engine.storageManager = storageManager;
    engine.initialized = true;

    const allowed = await engine.checkAccess('acme', 'get:/admin', {
      type: 'api',
      path: '/admin'
    }, { user: { role: 'admin' } });
    const denied = await engine.checkAccess('acme', 'get:/admin', {
      type: 'api',
      path: '/admin'
    }, { user: { role: 'ops' } });

    expect(allowed.allowed).toBe(true);
    expect(denied).toMatchObject({ allowed: false, reason: 'no-allow-rule' });
  });

  it('fails closed when an assigned policy is missing from storage', async () => {
    const storageManager = {
      get: vi.fn(async (key) => key === 'policy:tenant:acme' ? ['missing-policy'] : null)
    };
    const engine = new PolicyEngine();
    engine.storageManager = storageManager;
    engine.initialized = true;

    await expect(engine.checkAccess('acme', 'get:/admin', {
      type: 'api',
      path: '/admin'
    })).rejects.toThrow('Assigned policy missing-policy is missing or has no source');
  });
});
