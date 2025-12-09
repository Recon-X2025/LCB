/**
 * Service Mesh Manager - Internal DNS, mTLS, ACL, and routing
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { mkdir, writeFile, readFile } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import crypto from 'crypto';
import tls from 'tls';

export class ServiceMeshManager extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.basePath = config.basePath || './data/mesh';
    this.caCert = null;
    this.caKey = null;
    this.serviceCertificates = new Map(); // serviceId -> { cert, key }
    this.dnsRecords = new Map(); // fqdn -> { serviceId, tenant, address, port }
    this.routingTable = new Map(); // routeId -> route config
    this.aclRules = new Map(); // serviceId -> { allow: [], block: [] }
    this.initialized = false;
  }

  /**
   * Initialize service mesh
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Ensure mesh directory exists
    await mkdir(this.basePath, { recursive: true });
    await mkdir(join(this.basePath, 'certs'), { recursive: true });

    // Load or create CA
    await this.loadOrCreateCA();

    // Load DNS records
    await this.loadDNSRecords();

    // Load routing table
    await this.loadRoutingTable();

    // Load ACL rules
    await this.loadACLRules();

    this.initialized = true;
    console.log('✓ Service mesh initialized');
  }

  /**
   * Load or create CA certificate
   */
  async loadOrCreateCA() {
    const caCertPath = join(this.basePath, 'certs', 'ca.crt');
    const caKeyPath = join(this.basePath, 'certs', 'ca.key');

    if (existsSync(caCertPath) && existsSync(caKeyPath)) {
      // Load existing CA
      this.caCert = await readFile(caCertPath, 'utf-8');
      this.caKey = await readFile(caKeyPath, 'utf-8');
      console.log('✓ Loaded existing CA certificate');
    } else {
      // Create new CA
      const { cert, key } = this.generateCA();
      await writeFile(caCertPath, cert, 'utf-8');
      await writeFile(caKeyPath, key, 'utf-8');
      this.caCert = cert;
      this.caKey = key;
      console.log('✓ Created new CA certificate');
    }
  }

  /**
   * Generate CA certificate
   */
  generateCA() {
    const { generateKeyPairSync } = crypto;
    
    const { publicKey, privateKey } = generateKeyPairSync('rsa', {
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

    const cert = this.createCertificate({
      subject: { CN: 'LocalCloud CA', O: 'LocalCloud' },
      issuer: { CN: 'LocalCloud CA', O: 'LocalCloud' },
      publicKey,
      privateKey,
      isCA: true,
      validityDays: 365 * 10 // 10 years
    });

    return { cert, key: privateKey };
  }

  /**
   * Create certificate using Node.js X509Certificate (simplified approach)
   * Note: For production, consider using a library like 'node-forge' or 'pem'
   */
  createCertificate(options) {
    const {
      subject,
      issuer,
      publicKey,
      privateKey,
      isCA = false,
      validityDays = 365
    } = options;

    // Create certificate template
    const serialNumber = crypto.randomBytes(8).toString('hex');
    const notBefore = new Date();
    const notAfter = new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000);

    // Create certificate info
    const certInfo = {
      version: 'v3',
      serialNumber: `0x${serialNumber}`,
      subject: this.formatDN(subject),
      issuer: this.formatDN(issuer),
      notBefore: notBefore.toUTCString(),
      notAfter: notAfter.toUTCString(),
      publicKey: publicKey
    };

    // Create certificate data to sign
    const certData = JSON.stringify(certInfo);
    const sign = crypto.createSign('SHA256');
    sign.update(certData);
    sign.end();
    const signature = sign.sign(privateKey, 'base64');

    // Create PEM certificate
    // This is a simplified format - in production use proper X.509 encoding
    const certPEM = `-----BEGIN CERTIFICATE-----
${Buffer.from(JSON.stringify({ ...certInfo, signature, isCA })).toString('base64')}
-----END CERTIFICATE-----`;

    return certPEM;
  }

  /**
   * Format distinguished name
   */
  formatDN(dn) {
    const parts = [];
    if (dn.CN) parts.push(`CN=${dn.CN}`);
    if (dn.O) parts.push(`O=${dn.O}`);
    return parts.join(', ');
  }

  /**
   * Register service in mesh
   */
  async registerService(serviceId, tenant, options = {}) {
    await this.initialize();

    const {
      address = 'localhost',
      port = 3001,
      metadata = {}
    } = options;

    // Generate service certificate
    const { cert, key } = await this.generateServiceCertificate(serviceId, tenant);

    // Create DNS record
    const fqdn = `${serviceId}.${tenant}.local`;
    const dnsRecord = {
      fqdn,
      serviceId,
      tenant,
      address,
      port,
      metadata,
      registeredAt: new Date().toISOString()
    };

    this.dnsRecords.set(fqdn, dnsRecord);
    await this.saveDNSRecords();

    // Store certificate
    this.serviceCertificates.set(serviceId, { cert, key });
    await this.saveServiceCertificate(serviceId, cert, key);

    // Initialize ACL rules
    if (!this.aclRules.has(serviceId)) {
      this.aclRules.set(serviceId, { allow: [], block: [] });
      await this.saveACLRules();
    }

    this.emit('service-registered', { serviceId, tenant, fqdn });

    return {
      serviceId,
      tenant,
      fqdn,
      address,
      port,
      cert,
      key
    };
  }

  /**
   * Generate service certificate
   */
  async generateServiceCertificate(serviceId, tenant) {
    const { generateKeyPairSync } = crypto;
    
    const { publicKey, privateKey } = generateKeyPairSync('rsa', {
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

    const fqdn = `${serviceId}.${tenant}.local`;
    const cert = this.createCertificate({
      subject: { CN: fqdn, O: tenant },
      issuer: { CN: 'LocalCloud CA', O: 'LocalCloud' },
      publicKey,
      privateKey: this.caKey,
      isCA: false,
      validityDays: 365
    });

    return { cert, key: privateKey };
  }

  /**
   * Resolve DNS name
   */
  async resolveDNS(fqdn) {
    await this.initialize();

    const record = this.dnsRecords.get(fqdn);
    if (!record) {
      return null;
    }

    return {
      address: record.address,
      port: record.port,
      serviceId: record.serviceId,
      tenant: record.tenant
    };
  }

  /**
   * Add route
   */
  async addRoute(routeConfig) {
    await this.initialize();

    const {
      id,
      source,
      destination,
      method = '*',
      path = '*',
      priority = 0,
      metadata = {}
    } = routeConfig;

    if (!id || !source || !destination) {
      throw new Error('Route requires id, source, and destination');
    }

    const route = {
      id,
      source,
      destination,
      method,
      path,
      priority,
      metadata,
      createdAt: new Date().toISOString(),
      enabled: true
    };

    this.routingTable.set(id, route);
    await this.saveRoutingTable();

    this.emit('route-added', { routeId: id });

    return route;
  }

  /**
   * Remove route
   */
  async removeRoute(routeId) {
    await this.initialize();

    if (!this.routingTable.has(routeId)) {
      throw new Error(`Route ${routeId} not found`);
    }

    this.routingTable.delete(routeId);
    await this.saveRoutingTable();

    this.emit('route-removed', { routeId });

    return { success: true };
  }

  /**
   * List routes
   */
  async listRoutes(source = null) {
    await this.initialize();

    let routes = Array.from(this.routingTable.values());

    if (source) {
      routes = routes.filter(r => r.source === source);
    }

    return routes.sort((a, b) => b.priority - a.priority);
  }

  /**
   * Add ACL rule
   */
  async addACLRule(serviceId, rule) {
    await this.initialize();

    const {
      type, // 'allow' or 'block'
      target, // service ID or pattern
      metadata = {}
    } = rule;

    if (!['allow', 'block'].includes(type)) {
      throw new Error('ACL rule type must be "allow" or "block"');
    }

    if (!this.aclRules.has(serviceId)) {
      this.aclRules.set(serviceId, { allow: [], block: [] });
    }

    const acl = this.aclRules.get(serviceId);
    const ruleEntry = {
      id: `rule-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      target,
      type,
      metadata,
      createdAt: new Date().toISOString()
    };

    acl[type].push(ruleEntry);
    await this.saveACLRules();

    this.emit('acl-rule-added', { serviceId, rule: ruleEntry });

    return ruleEntry;
  }

  /**
   * Remove ACL rule
   */
  async removeACLRule(serviceId, ruleId) {
    await this.initialize();

    const acl = this.aclRules.get(serviceId);
    if (!acl) {
      throw new Error(`Service ${serviceId} has no ACL rules`);
    }

    // Remove from allow list
    const allowIndex = acl.allow.findIndex(r => r.id === ruleId);
    if (allowIndex !== -1) {
      acl.allow.splice(allowIndex, 1);
      await this.saveACLRules();
      this.emit('acl-rule-removed', { serviceId, ruleId });
      return { success: true };
    }

    // Remove from block list
    const blockIndex = acl.block.findIndex(r => r.id === ruleId);
    if (blockIndex !== -1) {
      acl.block.splice(blockIndex, 1);
      await this.saveACLRules();
      this.emit('acl-rule-removed', { serviceId, ruleId });
      return { success: true };
    }

    throw new Error(`ACL rule ${ruleId} not found`);
  }

  /**
   * Check if service can access target
   */
  async checkACL(sourceServiceId, targetServiceId) {
    await this.initialize();

    const acl = this.aclRules.get(sourceServiceId);
    if (!acl) {
      // No ACL rules = allow by default
      return { allowed: true, reason: 'no-rules' };
    }

    // Check block list first
    for (const blockRule of acl.block) {
      if (this.matchesPattern(targetServiceId, blockRule.target)) {
        return { allowed: false, reason: 'blocked', rule: blockRule };
      }
    }

    // Check allow list
    if (acl.allow.length > 0) {
      // If allow list exists, only allow if explicitly allowed
      for (const allowRule of acl.allow) {
        if (this.matchesPattern(targetServiceId, allowRule.target)) {
          return { allowed: true, reason: 'allowed', rule: allowRule };
        }
      }
      return { allowed: false, reason: 'not-allowed' };
    }

    // No allow rules = allow by default
    return { allowed: true, reason: 'default-allow' };
  }

  /**
   * Match pattern (supports wildcards)
   */
  matchesPattern(target, pattern) {
    if (pattern === '*') return true;
    if (pattern === target) return true;
    
    // Simple wildcard matching
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    return regex.test(target);
  }

  /**
   * Get service certificate
   */
  async getServiceCertificate(serviceId) {
    await this.initialize();

    const certData = this.serviceCertificates.get(serviceId);
    if (certData) {
      return certData;
    }

    // Try to load from disk
    const certPath = join(this.basePath, 'certs', `${serviceId}.crt`);
    const keyPath = join(this.basePath, 'certs', `${serviceId}.key`);

    if (existsSync(certPath) && existsSync(keyPath)) {
      const cert = await readFile(certPath, 'utf-8');
      const key = await readFile(keyPath, 'utf-8');
      this.serviceCertificates.set(serviceId, { cert, key });
      return { cert, key };
    }

    return null;
  }

  /**
   * Get CA certificate
   */
  getCACertificate() {
    return this.caCert;
  }

  /**
   * List services
   */
  async listServices(tenant = null) {
    await this.initialize();

    let services = Array.from(this.dnsRecords.values());

    if (tenant) {
      services = services.filter(s => s.tenant === tenant);
    }

    return services.map(record => ({
      serviceId: record.serviceId,
      tenant: record.tenant,
      fqdn: record.fqdn,
      address: record.address,
      port: record.port,
      metadata: record.metadata,
      registeredAt: record.registeredAt
    }));
  }

  /**
   * Get mesh status
   */
  async getMeshStatus() {
    await this.initialize();

    return {
      services: this.dnsRecords.size,
      routes: this.routingTable.size,
      aclRules: Array.from(this.aclRules.values()).reduce((sum, acl) => sum + acl.allow.length + acl.block.length, 0),
      certificates: this.serviceCertificates.size
    };
  }

  /**
   * Load DNS records
   */
  async loadDNSRecords() {
    try {
      const records = await this.storageManager.get('mesh:dns-records') || {};
      for (const [fqdn, record] of Object.entries(records)) {
        this.dnsRecords.set(fqdn, record);
      }
    } catch (err) {
      console.warn('Failed to load DNS records:', err.message);
    }
  }

  /**
   * Save DNS records
   */
  async saveDNSRecords() {
    const records = {};
    for (const [fqdn, record] of this.dnsRecords.entries()) {
      records[fqdn] = record;
    }
    await this.storageManager.put('mesh:dns-records', records);
  }

  /**
   * Load routing table
   */
  async loadRoutingTable() {
    try {
      const routes = await this.storageManager.get('mesh:routing-table') || {};
      for (const [routeId, route] of Object.entries(routes)) {
        this.routingTable.set(routeId, route);
      }
    } catch (err) {
      console.warn('Failed to load routing table:', err.message);
    }
  }

  /**
   * Save routing table
   */
  async saveRoutingTable() {
    const routes = {};
    for (const [routeId, route] of this.routingTable.entries()) {
      routes[routeId] = route;
    }
    await this.storageManager.put('mesh:routing-table', routes);
  }

  /**
   * Load ACL rules
   */
  async loadACLRules() {
    try {
      const rules = await this.storageManager.get('mesh:acl-rules') || {};
      for (const [serviceId, acl] of Object.entries(rules)) {
        this.aclRules.set(serviceId, acl);
      }
    } catch (err) {
      console.warn('Failed to load ACL rules:', err.message);
    }
  }

  /**
   * Save ACL rules
   */
  async saveACLRules() {
    const rules = {};
    for (const [serviceId, acl] of this.aclRules.entries()) {
      rules[serviceId] = acl;
    }
    await this.storageManager.put('mesh:acl-rules', rules);
  }

  /**
   * Save service certificate
   */
  async saveServiceCertificate(serviceId, cert, key) {
    const certPath = join(this.basePath, 'certs', `${serviceId}.crt`);
    const keyPath = join(this.basePath, 'certs', `${serviceId}.key`);
    
    await writeFile(certPath, cert, 'utf-8');
    await writeFile(keyPath, key, 'utf-8');
  }
}

// Singleton instance
let serviceMeshManagerInstance = null;

export function getServiceMeshManager() {
  if (!serviceMeshManagerInstance) {
    serviceMeshManagerInstance = new ServiceMeshManager();
  }
  return serviceMeshManagerInstance;
}

