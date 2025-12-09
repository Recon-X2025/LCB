/**
 * Worker Threads Module
 */

import { CryptoWorker } from './CryptoWorker.js';

// Singleton instances
let cryptoWorkerInstance = null;

/**
 * Get crypto worker instance
 */
export function getCryptoWorker() {
  if (!cryptoWorkerInstance) {
    cryptoWorkerInstance = new CryptoWorker();
  }
  return cryptoWorkerInstance;
}

export { CryptoWorker };

