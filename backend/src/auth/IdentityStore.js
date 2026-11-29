import bcrypt from 'bcryptjs';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { ROLES } from './Roles.js';

/**
 * Identity Store - Manages users, roles, and tenants
 */
export class IdentityStore {
  constructor() {
    this.storageManager = null;
    this.sessions = new Map(); // sessionId -> { userId, tenant, role, expiresAt }
    this.users = new Map(); // userId -> user data
  }

  /**
   * Initialize identity store
   */
  async initialize(storageManager) {
    this.storageManager = storageManager;
    
    // Load users from storage
    await this.loadUsers();

    // Bootstrap the first administrator only from explicitly supplied environment
    // credentials. Never ship or assume a default username/password.
    const bootstrapUsername = process.env.LCB_BOOTSTRAP_ADMIN_USERNAME;
    const bootstrapPassword = process.env.LCB_BOOTSTRAP_ADMIN_PASSWORD;
    if (this.users.size === 0 && (bootstrapUsername || bootstrapPassword)) {
      if (!bootstrapUsername || !bootstrapPassword) {
        throw new Error('Both LCB_BOOTSTRAP_ADMIN_USERNAME and LCB_BOOTSTRAP_ADMIN_PASSWORD are required');
      }
      if (bootstrapPassword.length < 16) {
        throw new Error('LCB_BOOTSTRAP_ADMIN_PASSWORD must contain at least 16 characters');
      }
      await this.createUser({
        username: bootstrapUsername,
        password: bootstrapPassword,
        role: ROLES.ADMIN,
        tenant: 'default'
      });
      delete process.env.LCB_BOOTSTRAP_ADMIN_USERNAME;
      delete process.env.LCB_BOOTSTRAP_ADMIN_PASSWORD;
      console.info('Initial administrator bootstrapped from environment credentials');
    } else if (this.users.size > 0) {
      // Ignore and clear bootstrap variables once an identity store already exists.
      delete process.env.LCB_BOOTSTRAP_ADMIN_USERNAME;
      delete process.env.LCB_BOOTSTRAP_ADMIN_PASSWORD;
    }

    console.log('✓ Identity store initialized');
  }

  /**
   * Load users from storage
   */
  async loadUsers() {
    try {
      const usersData = await this.storageManager.get('auth:users') || {};
      
      for (const [userId, userData] of Object.entries(usersData)) {
        this.users.set(userId, userData);
      }
    } catch (err) {
      console.error('Error loading users:', err);
    }
  }

  /**
   * Save users to storage
   */
  async saveUsers() {
    const usersData = {};
    for (const [userId, userData] of this.users.entries()) {
      // Don't store password hash in memory representation
      usersData[userId] = {
        ...userData,
        passwordHash: userData.passwordHash
      };
    }
    await this.storageManager.put('auth:users', usersData);
  }

  /**
   * Create a new user
   */
  async createUser({ username, password, role = ROLES.READONLY, tenant = 'default' }) {
    // Check if username already exists
    for (const user of this.users.values()) {
      if (user.username === username && user.tenant === tenant) {
        throw new Error(`User ${username} already exists in tenant ${tenant}`);
      }
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);
    
    const userId = `user-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const user = {
      id: userId,
      username,
      passwordHash,
      role,
      tenant,
      createdAt: new Date().toISOString(),
      external_id: null,
      provider: null, // 'local', 'saml', 'oidc'
      last_login: null,
      totpSecret: null,
      totpEnabled: false
    };

    this.users.set(userId, user);
    await this.saveUsers();

    return {
      id: userId,
      username,
      role,
      tenant,
      createdAt: user.createdAt,
      external_id: user.external_id,
      provider: user.provider,
      last_login: user.last_login,
      totpEnabled: user.totpEnabled
    };
  }

  /**
   * Authenticate user
   */
  async authenticate(username, password, tenant = 'default') {
    // Find user
    let user = null;
    for (const u of this.users.values()) {
      if (u.username === username && u.tenant === tenant) {
        user = u;
        break;
      }
    }

    if (!user) {
      throw new Error('Invalid username or password');
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      throw new Error('Invalid username or password');
    }

    // Update last login
    user.last_login = new Date().toISOString();
    await this.saveUsers();

    return {
      id: user.id,
      username: user.username,
      role: user.role,
      tenant: user.tenant,
      totpEnabled: user.totpEnabled
    };
  }

  /**
   * Create or update user from SSO provider
   */
  async createOrUpdateSSOUser({ external_id, provider, username, email, name, role = ROLES.READONLY, tenant = 'default' }) {
    // Find existing user by external_id and provider
    let user = null;
    for (const u of this.users.values()) {
      if (u.external_id === external_id && u.provider === provider) {
        user = u;
        break;
      }
    }

    // Also check by username in case external_id changed
    if (!user) {
      for (const u of this.users.values()) {
        if (u.username === username && u.tenant === tenant) {
          user = u;
          break;
        }
      }
    }

    if (user) {
      // Update existing user
      user.external_id = external_id;
      user.provider = provider;
      user.last_login = new Date().toISOString();
      if (email) {
        user.email = email;
      }
      if (name) {
        user.name = name;
      }
      await this.saveUsers();
    } else {
      // Create new user
      const userId = `user-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      user = {
        id: userId,
        username,
        passwordHash: null, // SSO users don't have passwords
        role,
        tenant,
        createdAt: new Date().toISOString(),
        external_id,
        provider,
        last_login: new Date().toISOString(),
        email: email || null,
        name: name || null,
        totpSecret: null,
        totpEnabled: false
      };
      this.users.set(userId, user);
      await this.saveUsers();
    }

    return {
      id: user.id,
      username: user.username,
      role: user.role,
      tenant: user.tenant,
      external_id: user.external_id,
      provider: user.provider,
      last_login: user.last_login,
      totpEnabled: user.totpEnabled
    };
  }

  /**
   * Update user TOTP secret
   */
  async setTOTPSecret(userId, secret) {
    const user = this.users.get(userId);
    if (!user) {
      throw new Error('User not found');
    }
    user.totpSecret = secret;
    user.totpEnabled = true;
    await this.saveUsers();
  }

  /**
   * Disable TOTP for user
   */
  async disableTOTP(userId) {
    const user = this.users.get(userId);
    if (!user) {
      throw new Error('User not found');
    }
    user.totpSecret = null;
    user.totpEnabled = false;
    await this.saveUsers();
  }

  /**
   * Get TOTP secret for user
   */
  getTOTPSecret(userId) {
    const user = this.users.get(userId);
    if (!user) {
      return null;
    }
    return user.totpSecret;
  }

  /**
   * Create session
   */
  createSession(user) {
    const sessionId = `session-${Date.now()}-${Math.random().toString(36).substr(2, 16)}`;
    const expiresAt = Date.now() + (24 * 60 * 60 * 1000); // 24 hours

    this.sessions.set(sessionId, {
      userId: user.id,
      username: user.username,
      role: user.role,
      tenant: user.tenant,
      expiresAt
    });

    return { sessionId, expiresAt };
  }

  /**
   * Get session
   */
  getSession(sessionId) {
    const session = this.sessions.get(sessionId);
    
    if (!session) {
      return null;
    }

    // Check expiration
    if (Date.now() > session.expiresAt) {
      this.sessions.delete(sessionId);
      return null;
    }

    return session;
  }

  /**
   * Delete session
   */
  deleteSession(sessionId) {
    this.sessions.delete(sessionId);
  }

  /**
   * Get user by ID
   */
  getUser(userId) {
    const user = this.users.get(userId);
    if (!user) {
      return null;
    }

    return {
      id: user.id,
      username: user.username,
      role: user.role,
      tenant: user.tenant,
      createdAt: user.createdAt,
      external_id: user.external_id,
      provider: user.provider,
      last_login: user.last_login,
      totpEnabled: user.totpEnabled
    };
  }

  /**
   * Get all users (filtered by tenant if provided)
   */
  getAllUsers(tenant = null) {
    const users = Array.from(this.users.values()).map(user => ({
      id: user.id,
      username: user.username,
      role: user.role,
      tenant: user.tenant,
      createdAt: user.createdAt,
      external_id: user.external_id,
      provider: user.provider,
      last_login: user.last_login,
      totpEnabled: user.totpEnabled
    }));

    if (tenant) {
      return users.filter(user => user.tenant === tenant);
    }

    return users;
  }

  /**
   * Update user role
   */
  async updateUserRole(userId, newRole) {
    const user = this.users.get(userId);
    if (!user) {
      throw new Error('User not found');
    }

    user.role = newRole;
    await this.saveUsers();

    return this.getUser(userId);
  }

  /**
   * Delete user
   */
  async deleteUser(userId) {
    if (!this.users.has(userId)) {
      throw new Error('User not found');
    }

    // Delete all sessions for this user
    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.userId === userId) {
        this.sessions.delete(sessionId);
      }
    }

    this.users.delete(userId);
    await this.saveUsers();
  }

  /**
   * Cleanup expired sessions
   */
  cleanupSessions() {
    const now = Date.now();
    for (const [sessionId, session] of this.sessions.entries()) {
      if (now > session.expiresAt) {
        this.sessions.delete(sessionId);
      }
    }
  }
}

// Singleton instance
let identityStoreInstance = null;

/**
 * Get or create identity store instance
 */
export function getIdentityStore() {
  return identityStoreInstance;
}

/**
 * Initialize identity store
 */
export async function initializeIdentityStore(storageManager) {
  if (!identityStoreInstance) {
    identityStoreInstance = new IdentityStore();
    await identityStoreInstance.initialize(storageManager);
    
    // Cleanup expired sessions every hour
    setInterval(() => {
      identityStoreInstance.cleanupSessions();
    }, 60 * 60 * 1000);
  }
  return identityStoreInstance;
}

