/**
 * SAML Service Provider - Handles SAML authentication flows
 */

import SamlStrategy from '@node-saml/passport-saml';
import { getIdentityStore } from '../IdentityStore.js';
import { getAuditLogger } from '../../audit/AuditLogger.js';

export class SAMLProvider {
  constructor() {
    this.strategy = null;
    this.config = null;
  }

  /**
   * Initialize SAML provider with configuration
   */
  initialize(config) {
    this.config = config;

    if (!config.entryPoint || !config.issuer || !config.cert) {
      throw new Error('SAML configuration requires entryPoint, issuer, and cert');
    }

    this.strategy = new SamlStrategy(
      {
        entryPoint: config.entryPoint,
        issuer: config.issuer,
        cert: config.cert,
        callbackUrl: config.callbackUrl || '/api/auth/saml/callback',
        identifierFormat: config.identifierFormat || 'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress',
        signatureAlgorithm: config.signatureAlgorithm || 'sha256',
        wantAssertionsSigned: config.wantAssertionsSigned !== false,
        wantMessageSigned: config.wantMessageSigned !== false,
        acceptedClockSkewMs: config.acceptedClockSkewMs || 0,
        disableRequestedAuthnContext: config.disableRequestedAuthnContext || false
      },
      async (profile, done) => {
        try {
          const identityStore = getIdentityStore();
          const auditLogger = getAuditLogger();

          // Extract user information from SAML profile
          const external_id = profile.nameID || profile['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] || profile.email;
          const email = profile.email || profile['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'] || profile.mail;
          const username = profile.username || profile['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] || email || external_id;
          const name = profile.displayName || profile['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] || username;
          const role = profile.role || profile['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] || 'READONLY';

          // Create or update user
          const user = await identityStore.createOrUpdateSSOUser({
            external_id,
            provider: 'saml',
            username,
            email,
            name,
            role: this.mapRole(role),
            tenant: config.defaultTenant || 'default'
          });

          // Audit log
          await auditLogger.log({
            event: 'sso-provisioning',
            userId: user.id,
            username: user.username,
            provider: 'saml',
            external_id,
            success: true
          });

          return done(null, user);
        } catch (err) {
          const auditLogger = getAuditLogger();
          await auditLogger.log({
            event: 'sso-provisioning',
            provider: 'saml',
            success: false,
            error: err.message
          });
          return done(err, null);
        }
      }
    );

    return this.strategy;
  }

  /**
   * Map SAML role to internal role
   */
  mapRole(samlRole) {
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

    const upperRole = (samlRole || '').toLowerCase();
    return roleMap[upperRole] || 'READONLY';
  }

  /**
   * Generate SAML authentication URL
   */
  getAuthUrl() {
    if (!this.strategy) {
      throw new Error('SAML provider not initialized');
    }
    return this.strategy.generateServiceProviderMetadata();
  }

  /**
   * Get strategy instance
   */
  getStrategy() {
    return this.strategy;
  }
}

// Singleton instance
let samlInstance = null;

/**
 * Get SAML provider instance
 */
export function getSAMLProvider() {
  if (!samlInstance) {
    samlInstance = new SAMLProvider();
  }
  return samlInstance;
}

