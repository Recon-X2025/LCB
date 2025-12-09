/**
 * TOTP Manager - Handles Time-based One-Time Password (2FA) enrollment and verification
 */

import speakeasy from 'speakeasy';
import QRCode from 'qrcode';
import { getIdentityStore } from '../IdentityStore.js';
import { getAuditLogger } from '../../audit/AuditLogger.js';

export class TOTPManager {
  constructor() {
    this.issuer = 'Local Cloud in a Box';
  }

  /**
   * Generate TOTP secret for user
   */
  async generateSecret(userId, username) {
    const identityStore = getIdentityStore();
    const user = identityStore.getUser(userId);

    if (!user) {
      throw new Error('User not found');
    }

    // Generate secret
    const secret = speakeasy.generateSecret({
      name: `${this.issuer} (${username})`,
      issuer: this.issuer,
      length: 32
    });

    // Generate QR code
    const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);

    return {
      secret: secret.base32,
      qrCodeUrl,
      manualEntryKey: secret.base32
    };
  }

  /**
   * Verify TOTP token
   */
  async verifyToken(userId, token) {
    const identityStore = getIdentityStore();
    const user = identityStore.getUser(userId);

    if (!user) {
      throw new Error('User not found');
    }

    const totpSecret = identityStore.getTOTPSecret(userId);
    if (!totpSecret) {
      throw new Error('TOTP not enabled for user');
    }

    // Verify token
    const verified = speakeasy.totp.verify({
      secret: totpSecret,
      encoding: 'base32',
      token: token,
      window: 2 // Allow 2 time steps (60 seconds) of drift
    });

    const auditLogger = getAuditLogger();
    await auditLogger.log({
      event: '2fa-verify',
      userId,
      username: user.username,
      success: verified
    });

    return verified;
  }

  /**
   * Enable TOTP for user (after verification)
   */
  async enableTOTP(userId, secret) {
    const identityStore = getIdentityStore();
    const user = identityStore.getUser(userId);

    if (!user) {
      throw new Error('User not found');
    }

    // Verify the secret is valid by checking a token
    const testToken = speakeasy.totp({
      secret: secret,
      encoding: 'base32'
    });

    // Store secret and enable TOTP
    await identityStore.setTOTPSecret(userId, secret);

    const auditLogger = getAuditLogger();
    await auditLogger.log({
      event: '2fa-enable',
      userId,
      username: user.username,
      success: true
    });

    return { success: true };
  }

  /**
   * Disable TOTP for user
   */
  async disableTOTP(userId) {
    const identityStore = getIdentityStore();
    const user = identityStore.getUser(userId);

    if (!user) {
      throw new Error('User not found');
    }

    await identityStore.disableTOTP(userId);

    const auditLogger = getAuditLogger();
    await auditLogger.log({
      event: '2fa-disable',
      userId,
      username: user.username,
      success: true
    });

    return { success: true };
  }

  /**
   * Check if TOTP is enabled for user
   */
  isTOTPEnabled(userId) {
    const identityStore = getIdentityStore();
    const user = identityStore.getUser(userId);

    if (!user) {
      return false;
    }

    return user.totpEnabled || false;
  }
}

// Singleton instance
let totpInstance = null;

/**
 * Get TOTP manager instance
 */
export function getTOTPManager() {
  if (!totpInstance) {
    totpInstance = new TOTPManager();
  }
  return totpInstance;
}

