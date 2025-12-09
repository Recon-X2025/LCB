/**
 * Provisioning Service
 * Device onboarding workflows for unattended provisioning
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getKMSEdge } from '../crypto/kms-edge.js';
import crypto from 'crypto';

// Optional QR code support (lazy loaded)
let QRCode = null;
async function loadQRCode() {
  if (QRCode === null) {
    try {
      QRCode = (await import('qrcode')).default;
    } catch (err) {
      QRCode = false; // Mark as unavailable
      console.warn('qrcode package not found, QR code generation disabled');
    }
  }
  return QRCode !== false ? QRCode : null;
}

export class ProvisioningService extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.kmsEdge = null;
    this.config = {
      tokenExpiration: config.tokenExpiration || 3600000, // 1 hour default
      maxTokens: config.maxTokens || 100,
      clusterEndpoint: config.clusterEndpoint || 'http://localhost:3001',
      ...config
    };
    
    this.tokens = new Map(); // token -> tokenData
    this.initialized = false;
  }

  /**
   * Initialize provisioning service
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    this.kmsEdge = getKMSEdge({
      hardwareBacked: false,
      fipsMode: false
    });
    await this.kmsEdge.initialize();

    // Load existing tokens
    await this.loadTokens();

    // Start token cleanup timer
    this.startTokenCleanup();

    this.initialized = true;
    console.log('✓ Provisioning service initialized');
  }

  /**
   * Generate one-time provisioning token
   */
  async generateToken(options = {}) {
    await this.initialize();

    const {
      ttl = this.config.tokenExpiration,
      label = null,
      allowedIPs = null,
      maxUses = 1
    } = options;

    // Generate secure token
    const token = this.generateSecureToken();
    const expiresAt = Date.now() + ttl;
    const createdAt = Date.now();

    const tokenData = {
      token,
      createdAt,
      expiresAt,
      label,
      allowedIPs,
      maxUses,
      usedCount: 0,
      usedBy: [],
      active: true
    };

    // Store token
    this.tokens.set(token, tokenData);
    await this.storeToken(token, tokenData);

    this.emit('token-generated', { token, expiresAt });

    return {
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      ttl: ttl / 1000, // seconds
      qrCode: await this.generateQRCode(token)
    };
  }

  /**
   * Accept provisioning token and bootstrap trust
   */
  async acceptToken(token, nodeInfo = {}) {
    await this.initialize();

    // Validate token
    const tokenData = this.tokens.get(token);
    if (!tokenData) {
      throw new Error('Invalid provisioning token');
    }

    if (!tokenData.active) {
      throw new Error('Token has been revoked');
    }

    if (Date.now() > tokenData.expiresAt) {
      throw new Error('Token has expired');
    }

    if (tokenData.usedCount >= tokenData.maxUses) {
      throw new Error('Token has reached maximum uses');
    }

    // Check IP restrictions if specified
    if (tokenData.allowedIPs && nodeInfo.ip) {
      if (!tokenData.allowedIPs.includes(nodeInfo.ip)) {
        throw new Error('IP address not allowed');
      }
    }

    // Increment usage
    tokenData.usedCount++;
    tokenData.usedBy.push({
      nodeId: nodeInfo.nodeId || this.generateNodeId(),
      ip: nodeInfo.ip,
      acceptedAt: Date.now()
    });

    // Update token
    await this.storeToken(token, tokenData);

    // Generate cluster credentials
    const credentials = await this.bootstrapTrust(token, nodeInfo);

    this.emit('token-accepted', { token, nodeInfo, credentials });

    return {
      success: true,
      credentials,
      clusterEndpoint: this.config.clusterEndpoint,
      nodeId: nodeInfo.nodeId || credentials.nodeId
    };
  }

  /**
   * Bootstrap trust and generate cluster credentials
   */
  async bootstrapTrust(token, nodeInfo) {
    // Generate node ID if not provided
    const nodeId = nodeInfo.nodeId || this.generateNodeId();

    // Generate cluster join credentials
    const joinKey = crypto.randomBytes(32);
    const joinKeyId = `join-key-${nodeId}-${Date.now()}`;

    // Store join key in KMS
    await this.kmsEdge.generateKey(joinKeyId, {
      algorithm: 'AES-256'
    });

    // Create cluster credentials
    const credentials = {
      nodeId,
      joinKey: joinKey.toString('hex'),
      joinKeyId,
      clusterEndpoint: this.config.clusterEndpoint,
      token: token,
      provisionedAt: Date.now()
    };

    // Store credentials for the node
    await this.storageManager.put(`provisioning:node:${nodeId}`, {
      nodeId,
      credentials,
      token,
      provisionedAt: Date.now()
    });

    // Generate cluster certificate (simplified - would use actual CA in production)
    const certificate = await this.generateCertificate(nodeId);

    credentials.certificate = certificate;

    return credentials;
  }

  /**
   * Generate certificate for node (simplified)
   */
  async generateCertificate(nodeId) {
    // In production, would use actual CA and generate proper certificate
    // For now, return a placeholder
    return {
      nodeId,
      issuedAt: Date.now(),
      expiresAt: Date.now() + (365 * 24 * 60 * 60 * 1000), // 1 year
      fingerprint: crypto.createHash('sha256').update(nodeId).digest('hex')
    };
  }

  /**
   * Generate QR code for token
   */
  async generateQRCode(token) {
    const QRCodeLib = await loadQRCode();
    if (!QRCodeLib) {
      return null; // QR code generation not available
    }

    const payload = {
      token,
      endpoint: this.config.clusterEndpoint,
      version: '1.0.0',
      timestamp: Date.now()
    };

    const qrData = JSON.stringify(payload);

    try {
      const qrCode = await QRCodeLib.toDataURL(qrData, {
        errorCorrectionLevel: 'M',
        type: 'image/png',
        width: 300
      });

      return qrCode;
    } catch (err) {
      console.warn('Failed to generate QR code:', err.message);
      return null;
    }
  }

  /**
   * Revoke token
   */
  async revokeToken(token) {
    await this.initialize();

    const tokenData = this.tokens.get(token);
    if (!tokenData) {
      throw new Error('Token not found');
    }

    tokenData.active = false;
    await this.storeToken(token, tokenData);

    this.emit('token-revoked', { token });

    return { success: true };
  }

  /**
   * List tokens
   */
  async listTokens() {
    await this.initialize();

    return Array.from(this.tokens.values()).map(tokenData => ({
      token: tokenData.token.substring(0, 8) + '...', // Partial token for display
      createdAt: new Date(tokenData.createdAt).toISOString(),
      expiresAt: new Date(tokenData.expiresAt).toISOString(),
      label: tokenData.label,
      usedCount: tokenData.usedCount,
      maxUses: tokenData.maxUses,
      active: tokenData.active
    }));
  }

  /**
   * Get token info
   */
  async getTokenInfo(token) {
    await this.initialize();

    const tokenData = this.tokens.get(token);
    if (!tokenData) {
      throw new Error('Token not found');
    }

    return {
      token: tokenData.token.substring(0, 8) + '...',
      createdAt: new Date(tokenData.createdAt).toISOString(),
      expiresAt: new Date(tokenData.expiresAt).toISOString(),
      label: tokenData.label,
      usedCount: tokenData.usedCount,
      maxUses: tokenData.maxUses,
      active: tokenData.active,
      usedBy: tokenData.usedBy
    };
  }

  /**
   * Generate secure token
   */
  generateSecureToken() {
    return `provision-${crypto.randomBytes(32).toString('hex')}`;
  }

  /**
   * Generate node ID
   */
  generateNodeId() {
    return `node-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  }

  /**
   * Store token
   */
  async storeToken(token, tokenData) {
    await this.storageManager.put(`provisioning:token:${token}`, tokenData);
  }

  /**
   * Load tokens from storage
   */
  async loadTokens() {
    try {
      const keys = await this.storageManager.list('provisioning:token:');
      
      for (const key of keys) {
        const tokenData = await this.storageManager.get(key);
        if (tokenData && tokenData.token) {
          this.tokens.set(tokenData.token, tokenData);
        }
      }

      console.log(`Loaded ${this.tokens.size} provisioning tokens`);
    } catch (err) {
      console.warn('Failed to load tokens:', err.message);
    }
  }

  /**
   * Start token cleanup timer
   */
  startTokenCleanup() {
    setInterval(() => {
      this.cleanupExpiredTokens();
    }, 60000); // Check every minute
  }

  /**
   * Cleanup expired tokens
   */
  async cleanupExpiredTokens() {
    const now = Date.now();
    const toRemove = [];

    for (const [token, tokenData] of this.tokens.entries()) {
      if (now > tokenData.expiresAt) {
        toRemove.push(token);
      }
    }

    for (const token of toRemove) {
      this.tokens.delete(token);
      await this.storageManager.delete(`provisioning:token:${token}`);
    }

    if (toRemove.length > 0) {
      console.log(`Cleaned up ${toRemove.length} expired tokens`);
      this.emit('tokens-cleaned', { count: toRemove.length });
    }
  }
}

// Singleton instance
let provisioningServiceInstance = null;

export function getProvisioningService(config = {}) {
  if (!provisioningServiceInstance) {
    provisioningServiceInstance = new ProvisioningService(config);
  }
  return provisioningServiceInstance;
}

