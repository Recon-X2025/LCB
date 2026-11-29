import { describe, expect, it } from 'vitest';
import { loadServices } from '../src/core/service-loader.js';

describe('Internal V1 service allowlist', () => {
  it('loads only file-storage and kv-store services', async () => {
    const services = await loadServices();
    expect([...services.keys()].sort()).toEqual(['file-storage', 'kv-store']);
  });
});
