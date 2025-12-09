import crypto from 'crypto';

/**
 * AES-256-GCM Encryption Utilities
 */
export class AESEncryption {
  constructor(key) {
    if (!key || key.length !== 32) {
      throw new Error('AES-256 requires a 32-byte key');
    }
    this.key = key;
    this.algorithm = 'aes-256-gcm';
    this.ivLength = 16;
    this.authTagLength = 16;
  }

  /**
   * Encrypt data
   */
  encrypt(plaintext) {
    if (typeof plaintext !== 'string') {
      plaintext = JSON.stringify(plaintext);
    }

    // Generate random IV
    const iv = crypto.randomBytes(this.ivLength);
    
    // Create cipher
    const cipher = crypto.createCipheriv(this.algorithm, this.key, iv);
    
    // Encrypt
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    // Get auth tag
    const authTag = cipher.getAuthTag();
    
    // Return IV + AuthTag + Encrypted data (all hex encoded)
    return {
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      encrypted: encrypted
    };
  }

  /**
   * Encrypt data to string format
   */
  encryptToString(plaintext) {
    const result = this.encrypt(plaintext);
    // Format: iv:authTag:encrypted
    return `${result.iv}:${result.authTag}:${result.encrypted}`;
  }

  /**
   * Decrypt data
   */
  decrypt(encryptedData) {
    let iv, authTag, encrypted;
    
    if (typeof encryptedData === 'string') {
      // Parse string format: iv:authTag:encrypted
      const parts = encryptedData.split(':');
      if (parts.length !== 3) {
        throw new Error('Invalid encrypted data format');
      }
      iv = Buffer.from(parts[0], 'hex');
      authTag = Buffer.from(parts[1], 'hex');
      encrypted = parts[2];
    } else {
      iv = Buffer.from(encryptedData.iv, 'hex');
      authTag = Buffer.from(encryptedData.authTag, 'hex');
      encrypted = encryptedData.encrypted;
    }

    // Create decipher
    const decipher = crypto.createDecipheriv(this.algorithm, this.key, iv);
    decipher.setAuthTag(authTag);
    
    // Decrypt
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    // Try to parse as JSON, otherwise return as string
    try {
      return JSON.parse(decrypted);
    } catch {
      return decrypted;
    }
  }

  /**
   * Generate a random 32-byte key
   */
  static generateKey() {
    return crypto.randomBytes(32);
  }

  /**
   * Derive key from password using PBKDF2
   */
  static deriveKeyFromPassword(password, salt) {
    return crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
  }
}

