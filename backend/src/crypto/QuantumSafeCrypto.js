/**
 * Quantum-Safe Cryptography
 * Phase 92: Quantum-Safe Cryptography
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import crypto from 'crypto';

export class QuantumSafeCrypto extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.algorithms = ['CRYSTALS-Kyber', 'CRYSTALS-Dilithium', 'SPHINCS+'];
    this.hybridEnabled = false;
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    console.log('✓ Quantum-Safe Crypto initialized');
  }
  
  async enableHybridEncryption() {
    this.hybridEnabled = true;
    await this.storageManager.put('quantum-crypto:hybrid', { enabled: true });
    this.emit('hybrid:enabled');
    return { success: true, message: 'Hybrid encryption enabled' };
  }
  
  async migrateKeys(keyId, algorithm) {
    if (!this.algorithms.includes(algorithm)) {
      throw new Error(`Unsupported algorithm: ${algorithm}`);
    }
    
    const migration = {
      keyId,
      algorithm,
      status: 'migrating',
      startedAt: new Date().toISOString()
    };
    
    await this.storageManager.put(`quantum-migration:${keyId}`, migration);
    this.emit('key:migrating', migration);
    return migration;
  }
  
  async getSupportedAlgorithms() {
    return this.algorithms;
  }
}

export function getQuantumSafeCrypto() {
  if (!global.quantumSafeCryptoInstance) {
    global.quantumSafeCryptoInstance = new QuantumSafeCrypto();
  }
  return global.quantumSafeCryptoInstance;
}

