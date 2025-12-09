/**
 * Crypto Worker - Offloads cryptographic operations to worker threads
 */

import { Worker } from 'worker_threads';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export class CryptoWorker {
  constructor() {
    this.workers = [];
    this.workerIndex = 0;
    this.maxWorkers = 2; // Number of worker threads
    this.workerPath = join(__dirname, 'crypto-worker-thread.js');
  }

  /**
   * Initialize worker pool
   */
  async initialize() {
    for (let i = 0; i < this.maxWorkers; i++) {
      const worker = new Worker(this.workerPath);
      this.workers.push(worker);
    }
    console.log(`✓ Crypto worker pool initialized (${this.maxWorkers} workers)`);
  }

  /**
   * Get next worker (round-robin)
   */
  getWorker() {
    const worker = this.workers[this.workerIndex];
    this.workerIndex = (this.workerIndex + 1) % this.workers.length;
    return worker;
  }

  /**
   * Hash data using worker thread
   */
  async hash(data, algorithm = 'sha256') {
    return new Promise((resolve, reject) => {
      const worker = this.getWorker();
      const requestId = `${Date.now()}-${Math.random()}`;

      const handler = (message) => {
        if (message.requestId === requestId) {
          worker.off('message', handler);
          if (message.error) {
            reject(new Error(message.error));
          } else {
            resolve(message.result);
          }
        }
      };

      worker.on('message', handler);
      worker.postMessage({
        requestId,
        operation: 'hash',
        data,
        algorithm
      });

      // Timeout after 5 seconds
      setTimeout(() => {
        worker.off('message', handler);
        reject(new Error('Crypto operation timeout'));
      }, 5000);
    });
  }

  /**
   * Encrypt data using worker thread
   */
  async encrypt(data, key, algorithm = 'aes-256-gcm') {
    return new Promise((resolve, reject) => {
      const worker = this.getWorker();
      const requestId = `${Date.now()}-${Math.random()}`;

      const handler = (message) => {
        if (message.requestId === requestId) {
          worker.off('message', handler);
          if (message.error) {
            reject(new Error(message.error));
          } else {
            resolve(message.result);
          }
        }
      };

      worker.on('message', handler);
      worker.postMessage({
        requestId,
        operation: 'encrypt',
        data,
        key,
        algorithm
      });

      setTimeout(() => {
        worker.off('message', handler);
        reject(new Error('Crypto operation timeout'));
      }, 5000);
    });
  }

  /**
   * Close all workers
   */
  async close() {
    for (const worker of this.workers) {
      await worker.terminate();
    }
    this.workers = [];
  }
}

