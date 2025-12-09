/**
 * Ephemeral Token Manager - Secure token injection for function runtime
 * Secrets are never written to disk in plaintext
 */

import crypto from 'crypto';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getKMSAdapter } from './KMSAdapter.js';

export class EphemeralTokenManager {
  constructor() {
    this.storageManager = null;
    this.kmsAdapter = null;
    this.activeTokens = new Map(); // tokenId -> { secretId, key, tenant, expiresAt }
    this.tokenCleanupInterval = null;
  }

  /**
   * Initialize token manager
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    this.kmsAdapter = getKMSAdapter();
    await this.kmsAdapter.initialize();

    // Start cleanup interval
    this.startCleanup();

    console.log('✓ Ephemeral token manager initialized');
  }

  /**
   * Generate ephemeral token for secret access
   */
  async generateToken(secretKey, tenant = 'default', ttlSeconds = 300) {
    // Get secret metadata
    const metadata = await this.storageManager.get(`secrets:${tenant}:${secretKey}`);
    if (!metadata) {
      throw new Error(`Secret not found: ${secretKey} for tenant ${tenant}`);
    }

    // Generate token
    const tokenId = `token-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    const expiresAt = Date.now() + (ttlSeconds * 1000);

    // Store token metadata (NOT the secret value)
    this.activeTokens.set(tokenId, {
      secretId: metadata.id,
      key: secretKey,
      tenant,
      expiresAt,
      createdAt: Date.now()
    });

    return {
      token: tokenId,
      expiresAt: new Date(expiresAt).toISOString(),
      ttl: ttlSeconds
    };
  }

  /**
   * Resolve token to secret value (only in memory, never written to disk)
   */
  async resolveToken(tokenId) {
    const tokenData = this.activeTokens.get(tokenId);
    if (!tokenData) {
      throw new Error(`Invalid or expired token: ${tokenId}`);
    }

    // Check expiration
    if (Date.now() > tokenData.expiresAt) {
      this.activeTokens.delete(tokenId);
      throw new Error(`Token expired: ${tokenId}`);
    }

    // Retrieve secret from KMS (never stored in token)
    const secretValue = await this.kmsAdapter.getSecret('lcb-secrets', tokenData.secretId);

    return {
      key: tokenData.key,
      value: secretValue,
      tenant: tokenData.tenant
    };
  }

  /**
   * Revoke token
   */
  revokeToken(tokenId) {
    const deleted = this.activeTokens.delete(tokenId);
    return { success: deleted };
  }

  /**
   * Get secrets for function runtime (returns tokens, not values)
   */
  async getSecretsForFunction(functionId, tenant = 'default', ttlSeconds = 300) {
    // Get all secrets for tenant
    const secrets = await this.storageManager.list(`secrets:${tenant}:`);
    
    const tokens = {};
    for (const secretKey of secrets) {
      const metadata = await this.storageManager.get(secretKey);
      if (metadata) {
        // Generate token for each secret
        const token = await this.generateToken(metadata.key, tenant, ttlSeconds);
        tokens[metadata.key] = {
          token: token.token,
          expiresAt: token.expiresAt
        };
      }
    }

    return tokens;
  }

  /**
   * Inject secrets into function runtime context
   * Returns a context object with token resolvers
   */
  async injectSecrets(functionId, tenant = 'default', ttlSeconds = 300) {
    const tokens = await this.getSecretsForFunction(functionId, tenant, ttlSeconds);

    // Create a secure context that can resolve tokens
    // The actual secret values are resolved on-demand, never stored
    return {
      secrets: Object.keys(tokens).reduce((acc, key) => {
        acc[key] = {
          // Lazy resolver - only resolves when accessed
          getValue: async () => {
            const token = tokens[key].token;
            const resolved = await this.resolveToken(token);
            return resolved.value;
          },
          token: tokens[key].token,
          expiresAt: tokens[key].expiresAt
        };
      }, {})
    };
  }

  /**
   * Start cleanup interval for expired tokens
   */
  startCleanup(intervalMs = 60000) { // Default: every minute
    if (this.tokenCleanupInterval) {
      clearInterval(this.tokenCleanupInterval);
    }

    this.tokenCleanupInterval = setInterval(() => {
      this.cleanupExpiredTokens();
    }, intervalMs);
  }

  /**
   * Cleanup expired tokens
   */
  cleanupExpiredTokens() {
    const now = Date.now();
    let cleaned = 0;

    for (const [tokenId, tokenData] of this.activeTokens.entries()) {
      if (now > tokenData.expiresAt) {
        this.activeTokens.delete(tokenId);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      console.log(`Cleaned up ${cleaned} expired tokens`);
    }
  }

  /**
   * Get active token count
   */
  getActiveTokenCount() {
    return this.activeTokens.size;
  }
}

// Singleton instance
let ephemeralTokenManagerInstance = null;

/**
 * Get ephemeral token manager instance
 */
export function getEphemeralTokenManager() {
  if (!ephemeralTokenManagerInstance) {
    ephemeralTokenManagerInstance = new EphemeralTokenManager();
  }
  return ephemeralTokenManagerInstance;
}

