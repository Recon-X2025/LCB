import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { existsSync } from 'fs';
import { LocalKVEngine } from '../src/core/storage/LocalKVEngine.js';

describe('LocalKVEngine key encoding', () => {
  let basePath;
  let engine;

  beforeEach(async () => {
    basePath = await mkdtemp(join(tmpdir(), 'lcb-local-kv-'));
    engine = new LocalKVEngine();
    await engine.initialize({ basePath });
  });

  afterEach(async () => {
    if (basePath) {
      await rm(basePath, { recursive: true, force: true });
    }
  });

  it('keeps keys that sanitize to the same legacy filename distinct', async () => {
    await engine.put('tenant/a', { value: 'slash-key' });
    await engine.put('tenant_a', { value: 'underscore-key' });

    expect(await engine.get('tenant/a')).toEqual({ value: 'slash-key' });
    expect(await engine.get('tenant_a')).toEqual({ value: 'underscore-key' });
    expect((await engine.list()).sort()).toEqual(['tenant/a', 'tenant_a']);
  });

  it('reconstructs original encoded keys after a restart', async () => {
    await engine.put('team/one:settings', { enabled: true });

    const restarted = new LocalKVEngine();
    await restarted.initialize({ basePath });

    expect(await restarted.list()).toContain('team/one:settings');
    expect(await restarted.get('team/one:settings')).toEqual({ enabled: true });
  });

  it('migrates legacy sanitized keys to reversible filenames on first access', async () => {
    const legacyPath = join(basePath, 'auth_users.json');
    await writeFile(legacyPath, JSON.stringify({ users: ['existing-user'] }), 'utf-8');

    expect(await engine.get('auth:users')).toEqual({ users: ['existing-user'] });
    expect(existsSync(legacyPath)).toBe(false);
    expect(await engine.list()).toContain('auth:users');
  });

  it('does not let a deleted encoded key fall back to a colliding legacy key', async () => {
    const legacyPath = join(basePath, 'tenant_a.json');
    await writeFile(legacyPath, JSON.stringify({ value: 'legacy-safe-key' }), 'utf-8');
    await engine.put('tenant/a', { value: 'encoded-key' });

    expect(await engine.delete('tenant/a')).toBe(true);
    expect(await engine.get('tenant/a')).toBeNull();
    expect(await engine.get('tenant_a')).toEqual({ value: 'legacy-safe-key' });
  });

  it('continues to read existing files for safe legacy keys', async () => {
    await writeFile(join(basePath, 'legacy-key.json'), JSON.stringify({ migrated: false }), 'utf-8');

    const restarted = new LocalKVEngine();
    await restarted.initialize({ basePath });

    expect(await restarted.get('legacy-key')).toEqual({ migrated: false });
  });

  it('rejects empty or non-string keys', async () => {
    await expect(engine.put('', 'value')).rejects.toThrow('Storage key must be a non-empty string');
    await expect(engine.get(null)).rejects.toThrow('Storage key must be a non-empty string');
  });
});
