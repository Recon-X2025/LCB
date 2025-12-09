import { KeyPairManager } from './KeyPairManager.js';
import { readFile } from 'fs/promises';

/**
 * Function Signing - Sign and verify local functions
 */
export class FunctionSigning {
  constructor(keyPairManager) {
    this.keyPairManager = keyPairManager;
    this.keyPair = null;
  }

  /**
   * Initialize and get keypair
   */
  async initialize() {
    if (!this.keyPair) {
      this.keyPair = await this.keyPairManager.getOrGenerateKeyPair('ECDSA');
    }
    return this.keyPair;
  }

  /**
   * Sign a function file
   */
  async signFunction(functionPath) {
    await this.initialize();
    
    const functionCode = await readFile(functionPath, 'utf-8');
    const signature = this.keyPairManager.sign(functionCode, this.keyPair.privateKey);
    
    return {
      functionPath,
      signature,
      publicKey: this.keyPair.publicKey,
      algorithm: this.keyPair.algorithm
    };
  }

  /**
   * Verify function signature
   */
  async verifyFunction(functionPath, signature, publicKey) {
    const functionCode = await readFile(functionPath, 'utf-8');
    return this.keyPairManager.verify(functionCode, signature, publicKey);
  }

  /**
   * Get public key for verification
   */
  async getPublicKey() {
    await this.initialize();
    return {
      publicKey: this.keyPair.publicKey,
      algorithm: this.keyPair.algorithm
    };
  }
}

