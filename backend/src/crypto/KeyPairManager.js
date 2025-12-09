import crypto from 'crypto';
import { writeFile, readFile, existsSync } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * KeyPair Manager - Generates and manages RSA/ECDSA keypairs
 */
export class KeyPairManager {
  constructor(keyStorePath) {
    this.keyStorePath = keyStorePath || join(__dirname, '../../data/keystore');
    this.keyPair = null;
  }

  /**
   * Generate RSA keypair
   */
  generateRSAKeyPair(modulusLength = 2048) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });

    return {
      publicKey,
      privateKey,
      algorithm: 'RSA',
      modulusLength
    };
  }

  /**
   * Generate ECDSA keypair
   */
  generateECDSAKeyPair(namedCurve = 'secp256k1') {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
      namedCurve,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });

    return {
      publicKey,
      privateKey,
      algorithm: 'ECDSA',
      namedCurve
    };
  }

  /**
   * Sign data with private key
   */
  sign(data, privateKey) {
    const sign = crypto.createSign('SHA256');
    sign.update(data);
    sign.end();
    return sign.sign(privateKey, 'hex');
  }

  /**
   * Verify signature with public key
   */
  verify(data, signature, publicKey) {
    const verify = crypto.createVerify('SHA256');
    verify.update(data);
    verify.end();
    return verify.verify(publicKey, signature, 'hex');
  }

  /**
   * Load keypair from file
   */
  async loadKeyPair() {
    if (this.keyPair) {
      return this.keyPair;
    }

    const keyPairPath = join(this.keyStorePath, 'keypair.json');
    
    if (!existsSync(keyPairPath)) {
      return null;
    }

    try {
      const data = await readFile(keyPairPath, 'utf-8');
      this.keyPair = JSON.parse(data);
      return this.keyPair;
    } catch (err) {
      throw new Error(`Failed to load keypair: ${err.message}`);
    }
  }

  /**
   * Save keypair to file
   */
  async saveKeyPair(keyPair) {
    const { mkdir } = await import('fs/promises');
    await mkdir(this.keyStorePath, { recursive: true });
    
    const keyPairPath = join(this.keyStorePath, 'keypair.json');
    await writeFile(keyPairPath, JSON.stringify(keyPair, null, 2), 'utf-8');
    
    this.keyPair = keyPair;
    return keyPair;
  }

  /**
   * Get or generate keypair
   */
  async getOrGenerateKeyPair(algorithm = 'ECDSA') {
    let keyPair = await this.loadKeyPair();
    
    if (!keyPair) {
      if (algorithm === 'RSA') {
        keyPair = this.generateRSAKeyPair();
      } else {
        keyPair = this.generateECDSAKeyPair();
      }
      
      await this.saveKeyPair(keyPair);
      console.log(`✓ Generated new ${algorithm} keypair`);
    }
    
    return keyPair;
  }
}

