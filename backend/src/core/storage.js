/**
 * Compatibility adapter for legacy service modules.
 *
 * Internal V1 uses the shared StorageManager so policy enforcement, key encoding,
 * encryption wrappers and the selected storage engine are consistent. The old
 * per-service filesystem/SQLite adapters are intentionally no longer created.
 */
import { getStorageManager } from './storage/StorageManager.js';

export class Storage {
  constructor() {
    this.manager = getStorageManager();
    // Legacy services call adapter.close() during stop; the shared manager is
    // owned by the backend process and must not be closed by an individual service.
    this.adapter = {
      close() {}
    };
  }

  async get(key) {
    return this.manager.get(key);
  }

  async set(key, value) {
    return this.manager.put(key, value);
  }

  async delete(key) {
    return this.manager.delete(key);
  }

  async has(key) {
    return (await this.manager.get(key)) !== null;
  }
}

export function createStorage(_adapter, _options) {
  return new Storage();
}

export const storage = createStorage();
