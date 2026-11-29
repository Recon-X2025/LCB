/**
 * Storage Engine Interface
 * All storage engines must implement this interface
 */
export class IStorageEngine {
  /**
   * Initialize the storage engine
   * @param {Object} config - Engine-specific configuration
   * @returns {Promise<void>}
   */
  async initialize(config) {
    throw new Error('initialize() must be implemented by storage engine');
  }

  /**
   * Put a key-value pair
   * @param {string} key - Storage key
   * @param {*} value - Value to store (will be serialized)
   * @returns {Promise<boolean>}
   */
  async put(key, value) {
    throw new Error('put() must be implemented by storage engine');
  }

  /**
   * Write multiple key-value pairs.
   * @param {{key: string, value: *}[]} items
   * @returns {Promise<boolean>}
   */
  async batchPut(items) {
    throw new Error('batchPut() must be implemented by storage engine');
  }

  /**
   * Delete multiple keys.
   * @param {string[]} keys
   * @returns {Promise<boolean>}
   */
  async batchDelete(keys) {
    throw new Error('batchDelete() must be implemented by storage engine');
  }

  /**
   * Get a value by key
   * @param {string} key - Storage key
   * @returns {Promise<*>} - Returns null if key doesn't exist
   */
  async get(key) {
    throw new Error('get() must be implemented by storage engine');
  }

  /**
   * Delete a key
   * @param {string} key - Storage key
   * @returns {Promise<boolean>} - Returns true if deleted, false if not found
   */
  async delete(key) {
    throw new Error('delete() must be implemented by storage engine');
  }

  /**
   * List all keys with optional prefix
   * @param {string} prefix - Optional prefix to filter keys
   * @returns {Promise<string[]>} - Array of keys
   */
  async list(prefix = '') {
    throw new Error('list() must be implemented by storage engine');
  }

  /**
   * Check if a key exists
   * @param {string} key - Storage key
   * @returns {Promise<boolean>}
   */
  async has(key) {
    const value = await this.get(key);
    return value !== null;
  }

  /**
   * Get storage statistics
   * @returns {Promise<Object>} - Stats object with keys, size, etc.
   */
  async getStats() {
    const keys = await this.list();
    return {
      totalKeys: keys.length,
      engine: this.constructor.name
    };
  }

  /**
   * Close/cleanup the storage engine
   * @returns {Promise<void>}
   */
  async close() {
    // Default implementation - override if needed
  }
}

