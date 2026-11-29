/**
 * Internal V1 contract for the deferred function runtime.
 * Execution stays disabled until it has a real OS/container isolation boundary.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { FunctionRuntime } from '../src/compute/FunctionRuntime.js';

describe('FunctionRuntime Internal V1 boundary', () => {
  let runtime;
  let root;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'lcb-function-runtime-'));
    runtime = new FunctionRuntime({
      functionsPath: join(root, 'functions'),
      sandboxPath: join(root, 'sandbox')
    });
    await runtime.initialize();
  });

  afterEach(async () => {
    if (root) {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('keeps arbitrary function execution disabled by default', () => {
    expect(runtime.executionEnabled).toBe(false);
  });

  it('rejects function creation while the runtime is disabled', async () => {
    await expect(runtime.createFunction('sample-function', {
      language: 'javascript',
      code: 'function handler() { return true; }'
    })).rejects.toMatchObject({ code: 'FUNCTION_RUNTIME_DISABLED' });
  });

  it('rejects function execution while the runtime is disabled', async () => {
    await expect(runtime.executeFunction('sample-function'))
      .rejects.toMatchObject({ code: 'FUNCTION_RUNTIME_DISABLED' });
  });

  it('rejects path traversal in function IDs before touching disk', async () => {
    await expect(runtime.createFunction('../outside', {
      language: 'javascript',
      code: 'return true;'
    })).rejects.toThrow('Invalid function ID');
  });

  it('keeps the supported language metadata deterministic', () => {
    expect(runtime.getFileExtension('javascript')).toBe('.js');
    expect(runtime.getFileExtension('python')).toBe('.py');
    expect(runtime.getFileExtension('go')).toBe('.go');
    expect(runtime.getFileExtension('rust')).toBe('.rs');
    expect(runtime.getDefaultRuntime('javascript')).toBe('node');
    expect(runtime.getDefaultRuntime('python')).toBe('python3');
  });
});
