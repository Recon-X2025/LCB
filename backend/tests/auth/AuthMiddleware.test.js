import { describe, it, expect, vi } from 'vitest';

vi.mock('../../src/auth/IdentityStore.js', () => ({
  getIdentityStore: vi.fn()
}));

vi.mock('../../src/auth/Roles.js', () => ({
  hasPermission: vi.fn()
}));

vi.mock('../../src/policy/PolicyEnforcement.js', () => ({
  enforceAPIPolicy: vi.fn()
}));

vi.mock('../../src/auth/TenantIsolation.js', () => ({
  TenantStorage: vi.fn()
}));

vi.mock('../../src/core/storage/StorageManager.js', () => ({
  getStorageManager: vi.fn()
}));

import { getIdentityStore } from '../../src/auth/IdentityStore.js';
import { hasPermission } from '../../src/auth/Roles.js';
import { enforceAPIPolicy } from '../../src/policy/PolicyEnforcement.js';
import { TenantStorage } from '../../src/auth/TenantIsolation.js';
import { getStorageManager } from '../../src/core/storage/StorageManager.js';
import { authMiddleware, requirePermission } from '../../src/auth/AuthMiddleware.js';

describe('AuthMiddleware', () => {
  it('attaches tenant storage without relying on CommonJS require', async () => {
    const session = {
      userId: 'user-1',
      username: 'operator',
      role: 'ops',
      tenant: 'acme'
    };
    const storageManager = { get: vi.fn() };
    const identityStore = { getSession: vi.fn().mockReturnValue(session) };
    getIdentityStore.mockReturnValue(identityStore);
    getStorageManager.mockReturnValue(storageManager);

    const request = { cookies: { sessionId: 'valid-session' } };
    const reply = { code: vi.fn().mockReturnThis(), send: vi.fn() };

    await authMiddleware(request, reply);
    const tenantStorage = request.tenantStorage('documents');

    expect(request.user).toEqual({
      id: 'user-1',
      username: 'operator',
      role: 'ops',
      tenant: 'acme'
    });
    expect(TenantStorage).toHaveBeenCalledWith(storageManager, 'acme', 'documents');
    expect(tenantStorage).toBeInstanceOf(TenantStorage);
    expect(reply.send).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated requests', async () => {
    const request = { cookies: {} };
    const reply = { code: vi.fn().mockReturnThis(), send: vi.fn() };

    await authMiddleware(request, reply);

    expect(reply.code).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith({
      error: 'Unauthorized - No session found'
    });
  });

  it('returns 503 when API policy evaluation fails', async () => {
    hasPermission.mockReturnValue(true);
    enforceAPIPolicy.mockRejectedValue(new Error('policy store unavailable'));
    const request = {
      user: { id: 'user-1', role: 'ops', tenant: 'acme' },
      log: { error: vi.fn() }
    };
    const reply = { sent: false, code: vi.fn().mockReturnThis(), send: vi.fn() };

    await requirePermission('services', 'get')(request, reply);

    expect(reply.code).toHaveBeenCalledWith(503);
    expect(reply.send).toHaveBeenCalledWith({
      error: 'Policy enforcement unavailable'
    });
  });
});
