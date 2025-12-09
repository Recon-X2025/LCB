import { writeFile, readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { randomBytes, pbkdf2Sync } from 'crypto';
import { AESEncryption } from './AESEncryption.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let keytar = null;
try {
  keytar = await import('keytar');
} catch (err) {
  console.warn('keytar not available, using encrypted keystore.json fallback');
}

/**
 * Secure Key Storage with OS Keychain Fallback
 */
export class KeyStorage {
  constructor(keystorePath) {
    this.keystorePath = keystorePath || join(__dirname, '../../data/keystore.json');
    this.serviceName = 'local-cloud-in-a-box';
    this.masterKey = null;
  }

  /**
   * Initialize key storage
   */
  async initialize() {
    // Try to get master key from OS keychain
    let masterKey = null;
    
    if (keytar) {
      try {
        masterKey = await keytar.default.getPassword(this.serviceName, 'master-key');
      } catch (err) {
        console.warn('Failed to access OS keychain:', err.message);
      }
    }

    // If not in keychain, try to load from encrypted keystore
    if (!masterKey) {
      masterKey = await this.loadMasterKeyFromKeystore();
    }

    // If still no key, generate and store one
    if (!masterKey) {
      masterKey = AESEncryption.generateKey().toString('hex');
      await this.storeMasterKey(masterKey);
      console.log('✓ Generated new master encryption key');
    }

    this.masterKey = Buffer.from(masterKey, 'hex');
    return this.masterKey;
  }

  /**
   * Store master key in OS keychain (preferred) or encrypted keystore
   */
  async storeMasterKey(masterKey) {
    // Try OS keychain first
    if (keytar) {
      try {
        await keytar.default.setPassword(this.serviceName, 'master-key', masterKey);
        console.log('✓ Stored master key in OS keychain');
        return;
      } catch (err) {
        console.warn('Failed to store in OS keychain:', err.message);
      }
    }

    // Fallback: Store in encrypted keystore.json
    // For keystore encryption, we use a password-derived key
    // In production, this password should come from environment variable
    const keystorePassword = process.env.KEYSTORE_PASSWORD || 'change-me-in-production';
    const salt = randomBytes(16);
    const derivedKey = AESEncryption.deriveKeyFromPassword(keystorePassword, salt);
    const encryption = new AESEncryption(derivedKey);

    const encrypted = encryption.encrypt(masterKey);
    
    const keystore = {
      version: '1.0',
      salt: salt.toString('hex'),
      encrypted: encrypted.encrypted,
      iv: encrypted.iv,
      authTag: encrypted.authTag
    };

    await mkdir(dirname(this.keystorePath), { recursive: true });
    await writeFile(this.keystorePath, JSON.stringify(keystore, null, 2), 'utf-8');
    console.log('✓ Stored master key in encrypted keystore.json');
  }

  /**
   * Load master key from encrypted keystore
   */
  async loadMasterKeyFromKeystore() {
    if (!existsSync(this.keystorePath)) {
      return null;
    }

    try {
      const keystoreData = await readFile(this.keystorePath, 'utf-8');
      const keystore = JSON.parse(keystoreData);

      // Derive key from password
      const keystorePassword = process.env.KEYSTORE_PASSWORD || 'change-me-in-production';
      const salt = Buffer.from(keystore.salt, 'hex');
      const derivedKey = AESEncryption.deriveKeyFromPassword(keystorePassword, salt);
      const encryption = new AESEncryption(derivedKey);

      const masterKey = encryption.decrypt({
        iv: keystore.iv,
        authTag: keystore.authTag,
        encrypted: keystore.encrypted
      });

      return masterKey;
    } catch (err) {
      console.warn('Failed to load master key from keystore:', err.message);
      return null;
    }
  }

  /**
   * Get encryption key for a specific purpose
   */
  async getEncryptionKey(purpose = 'default') {
    if (!this.masterKey) {
      await this.initialize();
    }

    // Derive purpose-specific key from master key
    const purposeKey = pbkdf2Sync(
      this.masterKey,
      purpose,
      10000,
      32,
      'sha256'
    );

    return purposeKey;
  }

  /**
   * Store a key securely
   */
  async storeKey(keyName, keyValue) {
    if (keytar) {
      try {
        await keytar.default.setPassword(this.serviceName, keyName, keyValue);
        return;
      } catch (err) {
        console.warn('Failed to store in OS keychain:', err.message);
      }
    }

    // Fallback: Encrypt and store in keystore
    const encryptionKey = await this.getEncryptionKey('key-storage');
    const encryption = new AESEncryption(encryptionKey);
    const encrypted = encryption.encryptToString(keyValue);

    // Load existing keystore or create new
    let keystore = {};
    if (existsSync(this.keystorePath)) {
      const data = await readFile(this.keystorePath, 'utf-8');
      keystore = JSON.parse(data);
    }

    if (!keystore.keys) {
      keystore.keys = {};
    }

    keystore.keys[keyName] = encrypted;
    await writeFile(this.keystorePath, JSON.stringify(keystore, null, 2), 'utf-8');
  }

  /**
   * Retrieve a stored key
   */
  async getKey(keyName) {
    // Try OS keychain first
    if (keytar) {
      try {
        const value = await keytar.default.getPassword(this.serviceName, keyName);
        if (value) {
          return value;
        }
      } catch (err) {
        // Fall through to keystore
      }
    }

    // Fallback: Load from encrypted keystore
    if (!existsSync(this.keystorePath)) {
      return null;
    }

    try {
      const keystoreData = await readFile(this.keystorePath, 'utf-8');
      const keystore = JSON.parse(keystoreData);

      if (!keystore.keys || !keystore.keys[keyName]) {
        return null;
      }

      const encryptionKey = await this.getEncryptionKey('key-storage');
      const encryption = new AESEncryption(encryptionKey);
      return encryption.decrypt(keystore.keys[keyName]);
    } catch (err) {
      console.warn(`Failed to retrieve key ${keyName}:`, err.message);
      return null;
    }
  }

  /**
   * Verify keystore integrity
   */
  async verifyIntegrity() {
    try {
      // Check if keystore file exists and is readable
      if (!existsSync(this.keystorePath)) {
        return false;
      }

      // Try to read and parse keystore
      const keystoreData = await readFile(this.keystorePath, 'utf-8');
      const keystore = JSON.parse(keystoreData);

      // Verify structure
      if (!keystore || typeof keystore !== 'object') {
        return false;
      }

      // Verify keys have required fields
      if (keystore.keys) {
        for (const [keyId, keyData] of Object.entries(keystore.keys)) {
          if (!keyData || typeof keyData !== 'string') {
            return false;
          }
        }
      }

      return true;
    } catch (err) {
      return false;
    }
  }
}


