/**
 * OIDC Client Provider - Handles OpenID Connect authentication flows
 */

import { Issuer, Client, generators } from 'openid-client';
import { getIdentityStore } from '../IdentityStore.js';
import { getAuditLogger } from '../../audit/AuditLogger.js';

export class OIDCProvider {
  constructor() {
    this.issuer = null;
    this.client = null;
    this.config = null;
    this.codeVerifiers = new Map(); // state -> codeVerifier
  }

  /**
   * Initialize OIDC provider with configuration
   */
  async initialize(config) {
    this.config = config;

    if (!config.issuer || !config.clientId || !config.clientSecret) {
      throw new Error('OIDC configuration requires issuer, clientId, and clientSecret');
    }

    // Discover issuer
    this.issuer = await Issuer.discover(config.issuer);

    // Create client
    this.client = new this.issuer.Client({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uris: [config.redirectUri || 'http://localhost:3001/api/auth/oidc/callback'],
      response_types: ['code'],
      scope: config.scope || 'openid profile email'
    });

    return this.client;
  }

  /**
   * Generate authorization URL
   */
  generateAuthUrl(state, nonce) {
    if (!this.client) {
      throw new Error('OIDC provider not initialized');
    }

    const codeVerifier = generators.codeVerifier();
    const codeChallenge = generators.codeChallenge(codeVerifier);

    // Store code verifier for later
    this.codeVerifiers.set(state, codeVerifier);

    const authUrl = this.client.authorizationUrl({
      redirect_uri: this.config.redirectUri || 'http://localhost:3001/api/auth/oidc/callback',
      scope: this.config.scope || 'openid profile email',
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256'
    });

    return authUrl;
  }

  /**
   * Handle OIDC callback
   */
  async handleCallback(params, state, nonce) {
    if (!this.client) {
      throw new Error('OIDC provider not initialized');
    }

    const codeVerifier = this.codeVerifiers.get(state);
    if (!codeVerifier) {
      throw new Error('Invalid state parameter');
    }

    // Exchange code for tokens
    const tokenSet = await this.client.callback(
      this.config.redirectUri || 'http://localhost:3001/api/auth/oidc/callback',
      params,
      { state, nonce, code_verifier: codeVerifier }
    );

    // Get user info
    const userInfo = await this.client.userinfo(tokenSet);

    // Clean up code verifier
    this.codeVerifiers.delete(state);

    // Create or update user
    const identityStore = getIdentityStore();
    const auditLogger = getAuditLogger();

    const external_id = userInfo.sub || userInfo.id;
    const email = userInfo.email;
    const username = userInfo.preferred_username || userInfo.username || email || external_id;
    const name = userInfo.name || userInfo.display_name || username;
    const role = userInfo.role || 'READONLY';

    const user = await identityStore.createOrUpdateSSOUser({
      external_id,
      provider: 'oidc',
      username,
      email,
      name,
      role: this.mapRole(role),
      tenant: this.config.defaultTenant || 'default'
    });

    // Audit log
    await auditLogger.log({
      event: 'sso-provisioning',
      userId: user.id,
      username: user.username,
      provider: 'oidc',
      external_id,
      success: true
    });

    return {
      user,
      tokenSet
    };
  }

  /**
   * Map OIDC role to internal role
   */
  mapRole(oidcRole) {
    const roleMap = {
      'admin': 'ADMIN',
      'administrator': 'ADMIN',
      'dev': 'DEV',
      'developer': 'DEV',
      'ops': 'OPS',
      'operator': 'OPS',
      'readonly': 'READONLY',
      'viewer': 'READONLY'
    };

    const upperRole = (oidcRole || '').toLowerCase();
    return roleMap[upperRole] || 'READONLY';
  }

  /**
   * Get client instance
   */
  getClient() {
    return this.client;
  }
}

// Singleton instance
let oidcInstance = null;

/**
 * Get OIDC provider instance
 */
export function getOIDCProvider() {
  if (!oidcInstance) {
    oidcInstance = new OIDCProvider();
  }
  return oidcInstance;
}

