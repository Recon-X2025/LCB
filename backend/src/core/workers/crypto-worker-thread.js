/**
 * Crypto Worker Thread
 * Handles cryptographic operations in a separate thread
 */

import { parentPort } from 'worker_threads';
import crypto from 'crypto';

parentPort.on('message', async (message) => {
  const { requestId, operation, data, key, algorithm } = message;

  try {
    let result;

    switch (operation) {
      case 'hash':
        const hash = crypto.createHash(algorithm);
        hash.update(typeof data === 'string' ? data : JSON.stringify(data));
        result = hash.digest('hex');
        break;

      case 'encrypt':
        // Simplified encryption (full implementation would use proper AES-GCM)
        const cipher = crypto.createCipher(algorithm, key);
        let encrypted = cipher.update(JSON.stringify(data), 'utf8', 'hex');
        encrypted += cipher.final('hex');
        result = encrypted;
        break;

      default:
        throw new Error(`Unknown operation: ${operation}`);
    }

    parentPort.postMessage({
      requestId,
      result
    });
  } catch (error) {
    parentPort.postMessage({
      requestId,
      error: error.message
    });
  }
});

