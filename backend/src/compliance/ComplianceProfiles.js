/**
 * Compliance Profiles - Predefined compliance profiles
 */

export class ComplianceProfiles {
  constructor() {
    this.profiles = {
      'default': {
        name: 'default',
        displayName: 'Default',
        description: 'Default compliance profile with basic rules',
        retentionDays: 365,
        encryptionOfMetadata: false,
        accessLoggingLevel: 'info',
        rules: [
          {
            name: 'default-retention',
            type: 'retention',
            category: 'storage',
            enabled: true,
            retentionDays: 365,
            resourceTypes: ['kv', 'queue', 'functions', 'containers']
          },
          {
            name: 'default-encryption',
            type: 'encryption',
            category: 'storage',
            enabled: false,
            requireEncryption: false,
            resourceTypes: ['kv', 'secrets']
          },
          {
            name: 'default-access',
            type: 'access',
            category: 'access',
            enabled: true,
            allowedRoles: ['ADMIN', 'DEV', 'OPS', 'READONLY'],
            deniedRoles: [],
            resourceTypes: ['*']
          },
          {
            name: 'default-logging',
            type: 'logging',
            category: 'logging',
            enabled: true,
            logLevel: 'info',
            requiredEvents: ['login', 'logout', 'sso-provisioning'],
            resourceTypes: ['*']
          }
        ]
      },
      'gdpr-lite': {
        name: 'gdpr-lite',
        displayName: 'GDPR Lite',
        description: 'Lightweight GDPR compliance profile with data retention and encryption requirements',
        retentionDays: 90,
        encryptionOfMetadata: true,
        accessLoggingLevel: 'info',
        rules: [
          {
            name: 'gdpr-retention',
            type: 'retention',
            category: 'storage',
            enabled: true,
            retentionDays: 90,
            resourceTypes: ['kv', 'queue', 'functions', 'containers', 'users']
          },
          {
            name: 'gdpr-encryption',
            type: 'encryption',
            category: 'storage',
            enabled: true,
            requireEncryption: true,
            resourceTypes: ['kv', 'secrets', 'users']
          },
          {
            name: 'gdpr-access',
            type: 'access',
            category: 'access',
            enabled: true,
            allowedRoles: ['ADMIN', 'DEV', 'OPS'],
            deniedRoles: [],
            resourceTypes: ['users', 'secrets']
          },
          {
            name: 'gdpr-logging',
            type: 'logging',
            category: 'logging',
            enabled: true,
            logLevel: 'info',
            requiredEvents: ['login', 'logout', 'sso-provisioning', 'data-access', 'data-deletion'],
            resourceTypes: ['*']
          },
          {
            name: 'gdpr-right-to-deletion',
            type: 'retention',
            category: 'storage',
            enabled: true,
            retentionDays: 30,
            resourceTypes: ['users'],
            description: 'Right to be forgotten - user data retention'
          }
        ]
      },
      'hipaa-lite': {
        name: 'hipaa-lite',
        displayName: 'HIPAA Lite',
        description: 'Lightweight HIPAA compliance profile with strict encryption and access controls',
        retentionDays: 2555, // 7 years
        encryptionOfMetadata: true,
        accessLoggingLevel: 'warn',
        rules: [
          {
            name: 'hipaa-retention',
            type: 'retention',
            category: 'storage',
            enabled: true,
            retentionDays: 2555, // 7 years
            resourceTypes: ['kv', 'queue', 'functions', 'containers', 'users', 'audit']
          },
          {
            name: 'hipaa-encryption',
            type: 'encryption',
            category: 'storage',
            enabled: true,
            requireEncryption: true,
            resourceTypes: ['kv', 'secrets', 'users', 'audit']
          },
          {
            name: 'hipaa-access',
            type: 'access',
            category: 'access',
            enabled: true,
            allowedRoles: ['ADMIN', 'OPS'],
            deniedRoles: ['READONLY'],
            resourceTypes: ['secrets', 'users', 'audit']
          },
          {
            name: 'hipaa-logging',
            type: 'logging',
            category: 'logging',
            enabled: true,
            logLevel: 'warn',
            requiredEvents: [
              'login',
              'logout',
              'sso-provisioning',
              'data-access',
              'data-deletion',
              'data-modification',
              'policy-violation',
              '2fa-verify'
            ],
            resourceTypes: ['*']
          },
          {
            name: 'hipaa-audit-retention',
            type: 'retention',
            category: 'storage',
            enabled: true,
            retentionDays: 2555, // 7 years
            resourceTypes: ['audit']
          }
        ]
      }
    };
  }

  /**
   * Get a compliance profile
   */
  getProfile(name) {
    return this.profiles[name] || null;
  }

  /**
   * Get all profiles
   */
  getAllProfiles() {
    return Object.values(this.profiles).map(profile => ({
      name: profile.name,
      displayName: profile.displayName,
      description: profile.description,
      retentionDays: profile.retentionDays,
      encryptionOfMetadata: profile.encryptionOfMetadata,
      accessLoggingLevel: profile.accessLoggingLevel,
      ruleCount: profile.rules?.length || 0
    }));
  }

  /**
   * Get profile summary
   */
  getProfileSummary(name) {
    const profile = this.getProfile(name);
    if (!profile) {
      return null;
    }

    return {
      name: profile.name,
      displayName: profile.displayName,
      description: profile.description,
      retentionDays: profile.retentionDays,
      encryptionOfMetadata: profile.encryptionOfMetadata,
      accessLoggingLevel: profile.accessLoggingLevel,
      ruleCount: profile.rules?.length || 0,
      enabledRuleCount: profile.rules?.filter(r => r.enabled).length || 0
    };
  }
}

// Singleton instance
let profilesInstance = null;

/**
 * Get compliance profiles instance
 */
export function getComplianceProfiles() {
  if (!profilesInstance) {
    profilesInstance = new ComplianceProfiles();
  }
  return profilesInstance;
}

