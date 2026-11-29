import { afterEach, describe, expect, it, vi } from 'vitest';
import { IdentityStore } from '../../src/auth/IdentityStore.js';
import { ROLES } from '../../src/auth/Roles.js';

describe('IdentityStore first-admin bootstrap', () => {
  const originalUsername = process.env.LCB_BOOTSTRAP_ADMIN_USERNAME;
  const originalPassword = process.env.LCB_BOOTSTRAP_ADMIN_PASSWORD;

  afterEach(() => {
    if (originalUsername === undefined) {
      delete process.env.LCB_BOOTSTRAP_ADMIN_USERNAME;
    } else {
      process.env.LCB_BOOTSTRAP_ADMIN_USERNAME = originalUsername;
    }

    if (originalPassword === undefined) {
      delete process.env.LCB_BOOTSTRAP_ADMIN_PASSWORD;
    } else {
      process.env.LCB_BOOTSTRAP_ADMIN_PASSWORD = originalPassword;
    }
  });

  it('creates the first admin only from explicit environment credentials', async () => {
    process.env.LCB_BOOTSTRAP_ADMIN_USERNAME = 'first-admin';
    const bootstrapPassword = 'a-random-password-with-32-characters';
    process.env.LCB_BOOTSTRAP_ADMIN_PASSWORD = bootstrapPassword;

    const storageManager = {
      get: vi.fn().mockResolvedValue(null),
      put: vi.fn().mockResolvedValue(true)
    };
    const identityStore = new IdentityStore();

    await identityStore.initialize(storageManager);
    const user = await identityStore.authenticate('first-admin', bootstrapPassword);

    expect(user).toMatchObject({ username: 'first-admin', role: ROLES.ADMIN, tenant: 'default' });
    expect(storageManager.put).toHaveBeenCalledWith('auth:users', expect.any(Object));
  });

  it('rejects partial bootstrap credentials', async () => {
    process.env.LCB_BOOTSTRAP_ADMIN_USERNAME = 'first-admin';
    delete process.env.LCB_BOOTSTRAP_ADMIN_PASSWORD;

    const identityStore = new IdentityStore();
    await expect(identityStore.initialize({
      get: vi.fn().mockResolvedValue(null),
      put: vi.fn()
    })).rejects.toThrow('Both LCB_BOOTSTRAP_ADMIN_USERNAME and LCB_BOOTSTRAP_ADMIN_PASSWORD are required');
  });

  it('requires a strong bootstrap password', async () => {
    process.env.LCB_BOOTSTRAP_ADMIN_USERNAME = 'first-admin';
    process.env.LCB_BOOTSTRAP_ADMIN_PASSWORD = 'short';

    const identityStore = new IdentityStore();
    await expect(identityStore.initialize({
      get: vi.fn().mockResolvedValue(null),
      put: vi.fn()
    })).rejects.toThrow('LCB_BOOTSTRAP_ADMIN_PASSWORD must contain at least 16 characters');
  });
});
