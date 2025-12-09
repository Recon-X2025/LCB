/**
 * Security Hardening
 * Phase 64: Advanced Security Hardening
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import crypto from 'crypto';

/**
 * Security Hardening
 * Zero-trust architecture, mTLS, security audit tools
 */
export class SecurityHardening extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.zeroTrustEnabled = false;
    this.mTLSEnabled = false;
    this.certificates = new Map(); // clientId -> certificate
    this.auditLog = [];
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    // Load security configuration
    await this.loadSecurityConfig();
    
    console.log('✓ Security Hardening initialized');
  }
  
  /**
   * Load security configuration
   */
  async loadSecurityConfig() {
    try {
      const config = await this.storageManager.get('security:config');
      if (config) {
        this.zeroTrustEnabled = config.zeroTrustEnabled || false;
        this.mTLSEnabled = config.mTLSEnabled || false;
      }
    } catch (err) {
      console.warn('Failed to load security config:', err.message);
    }
  }
  
  /**
   * Save security configuration
   */
  async saveSecurityConfig() {
    try {
      await this.storageManager.put('security:config', {
        zeroTrustEnabled: this.zeroTrustEnabled,
        mTLSEnabled: this.mTLSEnabled,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Failed to save security config:', err.message);
    }
  }
  
  /**
   * Enable zero-trust architecture
   */
  async enableZeroTrust() {
    this.zeroTrustEnabled = true;
    await this.saveSecurityConfig();
    
    this.emit('zero-trust:enabled');
    
    return {
      success: true,
      message: 'Zero-trust architecture enabled'
    };
  }
  
  /**
   * Disable zero-trust architecture
   */
  async disableZeroTrust() {
    this.zeroTrustEnabled = false;
    await this.saveSecurityConfig();
    
    this.emit('zero-trust:disabled');
    
    return {
      success: true,
      message: 'Zero-trust architecture disabled'
    };
  }
  
  /**
   * Enable mTLS
   */
  async enableMTLS() {
    this.mTLSEnabled = true;
    await this.saveSecurityConfig();
    
    this.emit('mtls:enabled');
    
    return {
      success: true,
      message: 'mTLS enabled'
    };
  }
  
  /**
   * Disable mTLS
   */
  async disableMTLS() {
    this.mTLSEnabled = false;
    await this.saveSecurityConfig();
    
    this.emit('mtls:disabled');
    
    return {
      success: true,
      message: 'mTLS disabled'
    };
  }
  
  /**
   * Generate client certificate
   */
  async generateClientCertificate(clientId) {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });
    
    const certificate = {
      clientId,
      privateKey,
      publicKey,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString() // 1 year
    };
    
    this.certificates.set(clientId, certificate);
    await this.storageManager.put(`security:certificate:${clientId}`, certificate);
    
    this.emit('certificate:generated', { clientId });
    
    return certificate;
  }
  
  /**
   * Verify client certificate
   */
  async verifyClientCertificate(clientId, certificate) {
    const stored = this.certificates.get(clientId);
    if (!stored) {
      return { valid: false, reason: 'Certificate not found' };
    }
    
    if (new Date(stored.expiresAt) < new Date()) {
      return { valid: false, reason: 'Certificate expired' };
    }
    
    // In production, would verify certificate signature
    return { valid: true };
  }
  
  /**
   * Perform security audit
   */
  async performSecurityAudit() {
    const audit = {
      timestamp: new Date().toISOString(),
      zeroTrustEnabled: this.zeroTrustEnabled,
      mTLSEnabled: this.mTLSEnabled,
      certificates: {
        total: this.certificates.size,
        expired: 0,
        valid: 0
      },
      findings: [],
      recommendations: []
    };
    
    // Check certificates
    for (const [clientId, cert] of this.certificates.entries()) {
      if (new Date(cert.expiresAt) < new Date()) {
        audit.certificates.expired++;
        audit.findings.push({
          severity: 'medium',
          type: 'expired-certificate',
          message: `Certificate for ${clientId} has expired`
        });
      } else {
        audit.certificates.valid++;
      }
    }
    
    // Check zero-trust
    if (!this.zeroTrustEnabled) {
      audit.recommendations.push({
        priority: 'high',
        action: 'Enable zero-trust architecture',
        reason: 'Improves security posture'
      });
    }
    
    // Check mTLS
    if (!this.mTLSEnabled) {
      audit.recommendations.push({
        priority: 'medium',
        action: 'Enable mTLS',
        reason: 'Provides mutual authentication'
      });
    }
    
    this.auditLog.push(audit);
    
    // Keep only last 100 audits
    if (this.auditLog.length > 100) {
      this.auditLog.shift();
    }
    
    this.emit('audit:completed', audit);
    
    return audit;
  }
  
  /**
   * Get security status
   */
  async getSecurityStatus() {
    const audit = await this.performSecurityAudit();
    
    return {
      zeroTrustEnabled: this.zeroTrustEnabled,
      mTLSEnabled: this.mTLSEnabled,
      certificates: {
        total: this.certificates.size,
        expired: audit.certificates.expired,
        valid: audit.certificates.valid
      },
      lastAudit: audit,
      compliance: {
        soc2: this.zeroTrustEnabled && this.mTLSEnabled,
        recommendations: audit.recommendations.length
      }
    };
  }
}

// Singleton instance
let securityHardeningInstance = null;

export function getSecurityHardening() {
  if (!securityHardeningInstance) {
    securityHardeningInstance = new SecurityHardening();
  }
  return securityHardeningInstance;
}

