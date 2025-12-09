/**
 * Partner Integration Hub
 * Phase 84: Partner Integration Hub
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class PartnerHub extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.integrations = new Map();
    this.webhooks = new Map();
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    await this.loadIntegrations();
    console.log('✓ Partner Hub initialized');
  }
  
  async loadIntegrations() {
    try {
      const keys = await this.storageManager.list('partner-integration:');
      for (const key of keys) {
        const integration = await this.storageManager.get(key);
        if (integration) this.integrations.set(integration.id, integration);
      }
    } catch (err) {
      console.warn('Failed to load integrations:', err.message);
    }
  }
  
  async registerIntegration(spec) {
    const integration = {
      id: spec.id,
      name: spec.name,
      partner: spec.partner,
      type: spec.type,
      enabled: true,
      createdAt: new Date().toISOString(),
      ...spec
    };
    this.integrations.set(integration.id, integration);
    await this.storageManager.put(`partner-integration:${integration.id}`, integration);
    this.emit('integration:registered', integration);
    return integration;
  }
  
  async createWebhook(spec) {
    const webhook = {
      id: `webhook-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      url: spec.url,
      events: spec.events || [],
      secret: spec.secret,
      enabled: true,
      createdAt: new Date().toISOString(),
      ...spec
    };
    this.webhooks.set(webhook.id, webhook);
    await this.storageManager.put(`webhook:${webhook.id}`, webhook);
    this.emit('webhook:created', webhook);
    return webhook;
  }
  
  async listIntegrations() {
    return Array.from(this.integrations.values());
  }
}

export function getPartnerHub() {
  if (!global.partnerHubInstance) {
    global.partnerHubInstance = new PartnerHub();
  }
  return global.partnerHubInstance;
}

