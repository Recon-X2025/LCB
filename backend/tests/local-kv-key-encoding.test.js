import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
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
    if (basePath) await rm(basePath, { recursive: true, force: true });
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
