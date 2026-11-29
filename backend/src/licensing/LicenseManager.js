/**
 * License Manager
 * Handles license key generation, validation, and activation (offline/online)
 */

import crypto from 'crypto';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class LicenseManager {
  constructor() {
    this.licensePath = process.env.LCB_LICENSE_PATH || './data/license.json';
    this.publicKeyPath = process.env.LCB_LICENSE_PUBLIC_KEY_PATH || './data/license-public.pem';
    this.privateKeyPath = process.env.LCB_LICENSE_PRIVATE_KEY_PATH || './data/license-private.pem';
    this.canSign = false;
    this.licenseServerUrl = process.env.LICENSE_SERVER_URL || 'https://license.localcloud.io';
    this.storageManager = null;
  }

  /**
   * Initialize license manager
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    // Ensure data directory exists
    await mkdir('./data', { recursive: true });
    
    // Generate or load key pair
    await this.ensureKeyPair();
    
    console.log('✓ License Manager initialized');
  }

  /**
   * Generate or load RSA key pair for license signing
   */
  async ensureKeyPair() {
    const hasPrivateKey = existsSync(this.privateKeyPath);
    const hasPublicKey = existsSync(this.publicKeyPath);

    if (hasPrivateKey && hasPublicKey) {
      this.canSign = true;
      return;
    }

    if (hasPrivateKey && !hasPublicKey) {
      const privateKey = await readFile(this.privateKeyPath, 'utf-8');
      const publicKey = crypto.createPublicKey(privateKey).export({
        type: 'spki',
        format: 'pem'
      });
      await writeFile(this.publicKeyPath, publicKey, { encoding: 'utf-8', flag: 'wx' });
      this.canSign = true;
      return;
    }

    // Production must never generate a new signing identity implicitly.
    // A public-only key is sufficient for validation but cannot issue licenses.
    if (process.env.NODE_ENV === 'production') {
      this.canSign = false;
      if (hasPublicKey) return;
      throw new Error('Provision LCB_LICENSE_PUBLIC_KEY_PATH; also provide LCB_LICENSE_PRIVATE_KEY_PATH to issue licenses.');
    }

    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });

    await writeFile(this.publicKeyPath, publicKey, 'utf-8');
    await writeFile(this.privateKeyPath, privateKey, 'utf-8');
    this.canSign = true;
    console.info('Local development license key pair generated');
  }

  /**
   * Generate a license key
   * @param {object} licenseData - License data (customer, features, expiry, etc.)
   * @returns {string} - Signed license key
   */
  async generateLicense(licenseData) {
    if (!this.canSign || !existsSync(this.privateKeyPath)) {
      throw new Error('License issuance is disabled; provision LCB_LICENSE_PRIVATE_KEY_PATH.');
    }

    const license = {
      id: crypto.randomBytes(16).toString('hex'),
      customer: licenseData.customer || 'Unknown',
      email: licenseData.email || '',
      features: licenseData.features || [],
      maxTenants: licenseData.maxTenants || 1,
      maxUsers: licenseData.maxUsers || 10,
      maxStorage: licenseData.maxStorage || 1073741824, // 1GB default
      issuedAt: new Date().toISOString(),
      expiresAt: licenseData.expiresAt || null,
      version: '1.0'
    };

    // Sign license
    const licenseString = JSON.stringify(license);
    const privateKey = await readFile(this.privateKeyPath, 'utf-8');
    const signature = crypto.sign('sha256', Buffer.from(licenseString), {
      key: privateKey,
      padding: crypto.constants.RSA_PKCS1_PSS_PADDING
    });

    const signedLicense = {
      license,
      signature: signature.toString('base64'),
      signedAt: new Date().toISOString()
    };

    return JSON.stringify(signedLicense, null, 2);
  }

  /**
   * Validate license signature
   * @param {object} signedLicense - Signed license object
   * @returns {boolean} - True if signature is valid
   */
  async validateSignature(signedLicense) {
    try {
      const publicKey = await readFile(this.publicKeyPath, 'utf-8');
      const licenseString = JSON.stringify(signedLicense.license);
      const signature = Buffer.from(signedLicense.signature, 'base64');

      const isValid = crypto.verify(
        'sha256',
        Buffer.from(licenseString),
        {
          key: publicKey,
          padding: crypto.constants.RSA_PKCS1_PSS_PADDING
        },
        signature
      );

      return isValid;
    } catch (err) {
      console.error('License signature validation error:', err);
      return false;
    }
  }

  /**
   * Load license from file
   */
  async loadLicense() {
    if (!existsSync(this.licensePath)) {
      return null;
    }

    try {
      const licenseContent = await readFile(this.licensePath, 'utf-8');
      return JSON.parse(licenseContent);
    } catch (err) {
      console.error('Error loading license:', err);
      return null;
    }
  }

  /**
   * Save license to file
   */
  async saveLicense(signedLicense) {
    await writeFile(this.licensePath, JSON.stringify(signedLicense, null, 2), 'utf-8');
    await this.storageManager.put('license:active', signedLicense);
  }

  /**
   * Activate license (offline - from file)
   * @param {string} licenseFilePath - Path to license file
   */
  async activateOffline(licenseFilePath) {
    try {
      const licenseContent = await readFile(licenseFilePath, 'utf-8');
      const signedLicense = JSON.parse(licenseContent);

      // Validate signature
      const isValid = await this.validateSignature(signedLicense);
      if (!isValid) {
        throw new Error('Invalid license signature');
      }

      // Validate expiry
      if (signedLicense.license.expiresAt) {
        const expiresAt = new Date(signedLicense.license.expiresAt);
        if (expiresAt < new Date()) {
          throw new Error('License has expired');
        }
      }

      // Save license
      await this.saveLicense(signedLicense);
      
      console.log('✓ License activated (offline)');
      return { success: true, license: signedLicense.license };
    } catch (err) {
      console.error('Offline activation failed:', err);
      throw err;
    }
  }

  /**
   * Activate license (online - from license server)
   * @param {string} licenseKey - License key string
   * @param {string} machineId - Machine identifier
   */
  async activateOnline(licenseKey, machineId) {
    try {
      const response = await fetch(`${this.licenseServerUrl}/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          licenseKey,
          machineId,
          product: 'localcloud-box',
          version: '1.0'
        })
      });

      if (!response.ok) {
        throw new Error(`License server error: ${response.statusText}`);
      }

      const data = await response.json();
      const signedLicense = data.license;

      // Validate signature
      const isValid = await this.validateSignature(signedLicense);
      if (!isValid) {
        throw new Error('Invalid license signature from server');
      }

      // Save license
      await this.saveLicense(signedLicense);
      
      console.log('✓ License activated (online)');
      return { success: true, license: signedLicense.license };
    } catch (err) {
      console.error('Online activation failed:', err);
      throw err;
    }
  }

  /**
   * Get machine ID (for online activation)
   */
  getMachineId() {
    const os = require('os');
    const networkInterfaces = os.networkInterfaces();
    const macAddress = Object.values(networkInterfaces)
      .flat()
      .find(iface => !iface.internal && iface.mac !== '00:00:00:00:00:00')
      ?.mac || 'unknown';
    
    const hostname = os.hostname();
    const machineId = crypto.createHash('sha256')
      .update(`${hostname}-${macAddress}`)
      .digest('hex')
      .substring(0, 32);
    
    return machineId;
  }

  /**
   * Check if license is valid
   */
  async isValid() {
    const license = await this.loadLicense();
    if (!license) {
      return { valid: false, reason: 'No license found' };
    }

    // Check signature
    const signatureValid = await this.validateSignature(license);
    if (!signatureValid) {
      return { valid: false, reason: 'Invalid license signature' };
    }

    // Check expiry
    if (license.license.expiresAt) {
      const expiresAt = new Date(license.license.expiresAt);
      if (expiresAt < new Date()) {
        return { valid: false, reason: 'License has expired' };
      }
    }

    return { valid: true, license: license.license };
  }

  /**
   * Get license information
   */
  async getLicenseInfo() {
    const license = await this.loadLicense();
    if (!license) {
      return null;
    }

    const validation = await this.isValid();
    return {
      ...license.license,
      valid: validation.valid,
      reason: validation.reason
    };
  }

  /**
   * Check if feature is enabled
   */
  async hasFeature(feature) {
    const validation = await this.isValid();
    if (!validation.valid) {
      return false;
    }

    const license = validation.license;
    return license.features.includes(feature) || license.features.includes('*');
  }
}

// Singleton instance
let licenseManagerInstance = null;

/**
 * Get license manager instance
 */
export function getLicenseManager() {
  if (!licenseManagerInstance) {
    licenseManagerInstance = new LicenseManager();
  }
  return licenseManagerInstance;
}

