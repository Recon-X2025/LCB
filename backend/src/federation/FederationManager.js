/**
 * Federation Manager - Handles multi-region federation with signed tokens
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { KeyPairManager } from '../crypto/KeyPairManager.js';
import crypto from 'crypto';
import { mkdir } from 'fs/promises';
import { join } from 'path';
import fetch from 'node-fetch';

export class FederationManager extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.keyPairManager = null;
    this.keyPair = null;
    this.federatedRegions = new Map(); // regionId -> region info
    this.handshakeTokens = new Map(); // tokenId -> token data
    this.initialized = false;
  }

  /**
   * Initialize federation manager
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Initialize key pair manager
    const keyStorePath = join(process.cwd(), 'data', 'federation-keystore');
    this.keyPairManager = new KeyPairManager(keyStorePath);
    this.keyPair = await this.keyPairManager.getOrGenerateKeyPair('ECDSA');

    // Load federated regions
    await this.loadFederatedRegions();

    this.initialized = true;
    console.log('✓ Federation manager initialized');
  }

  /**
   * Load federated regions from storage
   */
  async loadFederatedRegions() {
    try {
      const regions = await this.storageManager.get('federation:regions') || {};
      for (const [regionId, regionData] of Object.entries(regions)) {
        this.federatedRegions.set(regionId, regionData);
      }
    } catch (err) {
      console.warn('Failed to load federated regions:', err.message);
    }
  }

  /**
   * Save federated regions to storage
   */
  async saveFederatedRegions() {
    const regions = {};
    for (const [regionId, regionData] of this.federatedRegions.entries()) {
      regions[regionId] = regionData;
    }
    await this.storageManager.put('federation:regions', regions);
  }

  /**
   * Generate handshake token
   */
  async generateHandshakeToken(regionId, expiresIn = 3600000) { // 1 hour default
    await this.initialize();

    const tokenId = `token-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    const expiresAt = Date.now() + expiresIn;

    const tokenData = {
      tokenId,
      regionId,
      issuedAt: Date.now(),
      expiresAt,
      issuer: 'local-region',
      nonce: crypto.randomBytes(16).toString('hex')
    };

    // Sign token
    const tokenString = JSON.stringify(tokenData);
    const signature = this.keyPairManager.sign(tokenString, this.keyPair.privateKey);

    const signedToken = {
      ...tokenData,
      signature,
      publicKey: this.keyPair.publicKey,
      algorithm: this.keyPair.algorithm
    };

    // Store token
    this.handshakeTokens.set(tokenId, signedToken);

    // Clean up expired tokens
    this.cleanupExpiredTokens();

    return signedToken;
  }

  /**
   * Verify handshake token
   */
  async verifyHandshakeToken(signedToken) {
    await this.initialize();

    const { signature, publicKey, algorithm, ...tokenData } = signedToken;

    // Check expiration
    if (tokenData.expiresAt && Date.now() > tokenData.expiresAt) {
      throw new Error('Handshake token has expired');
    }

    // Verify signature
    const tokenString = JSON.stringify(tokenData);
    const isValid = this.keyPairManager.verify(tokenString, signature, publicKey);

    if (!isValid) {
      throw new Error('Invalid handshake token signature');
    }

    return tokenData;
  }

  /**
   * Initiate handshake with remote region
   */
  async initiateHandshake(remoteUrl, regionId = null) {
    await this.initialize();

    try {
      // Generate handshake token
      const token = await this.generateHandshakeToken(regionId || 'local-region');

      // Send handshake request
      const handshakeRequest = {
        type: 'handshake-init',
        token,
        localRegion: {
          id: regionId || 'local-region',
          url: this.getLocalUrl(),
          publicKey: this.keyPair.publicKey,
          algorithm: this.keyPair.algorithm,
          capabilities: ['functions', 'plugins', 'apis', 'messaging']
        }
      };

      const response = await fetch(`${remoteUrl}/api/federation/handshake`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(handshakeRequest),
        timeout: 10000
      });

      if (!response.ok) {
        throw new Error(`Handshake failed: ${response.statusText}`);
      }

      const handshakeResponse = await response.json();

      if (!handshakeResponse.success) {
        throw new Error(handshakeResponse.error || 'Handshake failed');
      }

      // Verify remote region's token
      const remoteToken = await this.verifyHandshakeToken(handshakeResponse.token);

      // Store federated region
      const regionData = {
        id: handshakeResponse.region.id,
        url: remoteUrl,
        publicKey: handshakeResponse.region.publicKey,
        algorithm: handshakeResponse.region.algorithm,
        capabilities: handshakeResponse.region.capabilities || [],
        connectedAt: new Date().toISOString(),
        lastHeartbeat: Date.now(),
        status: 'connected'
      };

      this.federatedRegions.set(regionData.id, regionData);
      await this.saveFederatedRegions();

      this.emit('region-connected', regionData);

      return {
        success: true,
        region: regionData
      };
    } catch (err) {
      this.emit('handshake-failed', { url: remoteUrl, error: err.message });
      throw err;
    }
  }

  /**
   * Handle incoming handshake request
   */
  async handleHandshake(handshakeRequest) {
    await this.initialize();

    try {
      // Verify incoming token
      const tokenData = await this.verifyHandshakeToken(handshakeRequest.token);

      // Generate response token
      const responseToken = await this.generateHandshakeToken('local-region');

      // Return handshake response
      return {
        success: true,
        token: responseToken,
        region: {
          id: 'local-region',
          url: this.getLocalUrl(),
          publicKey: this.keyPair.publicKey,
          algorithm: this.keyPair.algorithm,
          capabilities: ['functions', 'plugins', 'apis', 'messaging']
        }
      };
    } catch (err) {
      return {
        success: false,
        error: err.message
      };
    }
  }

  /**
   * Add federated region
   */
  async addRegion(url, regionId = null) {
    await this.initialize();

    try {
      const result = await this.initiateHandshake(url, regionId);
      return result;
    } catch (err) {
      throw new Error(`Failed to add federated region: ${err.message}`);
    }
  }

  /**
   * Remove federated region
   */
  async removeRegion(regionId) {
    await this.initialize();

    if (!this.federatedRegions.has(regionId)) {
      throw new Error(`Region ${regionId} not found`);
    }

    this.federatedRegions.delete(regionId);
    await this.saveFederatedRegions();

    this.emit('region-removed', { regionId });

    return { success: true };
  }

  /**
   * List federated regions
   */
  async listRegions() {
    await this.initialize();

    return Array.from(this.federatedRegions.values());
  }

  /**
   * Get federated region by ID
   */
  async getRegion(regionId) {
    await this.initialize();

    return this.federatedRegions.get(regionId) || null;
  }

  /**
   * Send heartbeat to federated region
   */
  async sendHeartbeat(regionId) {
    await this.initialize();

    const region = this.federatedRegions.get(regionId);
    if (!region) {
      throw new Error(`Region ${regionId} not found`);
    }

    try {
      const response = await fetch(`${region.url}/api/federation/heartbeat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          regionId: 'local-region',
          timestamp: Date.now()
        }),
        timeout: 5000
      });

      if (response.ok) {
        region.lastHeartbeat = Date.now();
        region.status = 'connected';
        await this.saveFederatedRegions();
        return true;
      } else {
        region.status = 'disconnected';
        await this.saveFederatedRegions();
        return false;
      }
    } catch (err) {
      region.status = 'disconnected';
      await this.saveFederatedRegions();
      return false;
    }
  }

  /**
   * Cleanup expired tokens
   */
  cleanupExpiredTokens() {
    const now = Date.now();
    for (const [tokenId, token] of this.handshakeTokens.entries()) {
      if (token.expiresAt && now > token.expiresAt) {
        this.handshakeTokens.delete(tokenId);
      }
    }
  }

  /**
   * Get local URL (for handshake)
   */
  getLocalUrl() {
    // This should be configurable
    const port = process.env.PORT || 3001;
    const host = process.env.HOST || 'localhost';
    return `http://${host}:${port}`;
  }

  /**
   * Get public key for this region
   */
  async getPublicKey() {
    await this.initialize();
    return {
      publicKey: this.keyPair.publicKey,
      algorithm: this.keyPair.algorithm
    };
  }
}

// Singleton instance
let federationManagerInstance = null;

export function getFederationManager() {
  if (!federationManagerInstance) {
    federationManagerInstance = new FederationManager();
  }
  return federationManagerInstance;
}

