/**
 * OEM Manager
 * Phase 73: Hardware OEM Partnerships
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class OEMManager extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.partners = new Map();
    this.devices = new Map();
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    await this.loadPartners();
    await this.loadDevices();
    console.log('✓ OEM Manager initialized');
  }
  
  async loadPartners() {
    try {
      const keys = await this.storageManager.list('oem-partner:');
      for (const key of keys) {
        const partner = await this.storageManager.get(key);
        if (partner) this.partners.set(partner.id, partner);
      }
    } catch (err) {
      console.warn('Failed to load OEM partners:', err.message);
    }
  }
  
  async loadDevices() {
    try {
      const keys = await this.storageManager.list('oem-device:');
      for (const key of keys) {
        const device = await this.storageManager.get(key);
        if (device) this.devices.set(device.id, device);
      }
    } catch (err) {
      console.warn('Failed to load OEM devices:', err.message);
    }
  }
  
  async registerPartner(spec) {
    const partner = {
      id: spec.id,
      name: spec.name,
      certified: false,
      createdAt: new Date().toISOString(),
      ...spec
    };
    this.partners.set(partner.id, partner);
    await this.storageManager.put(`oem-partner:${partner.id}`, partner);
    this.emit('partner:registered', partner);
    return partner;
  }
  
  async certifyDevice(spec) {
    const device = {
      id: spec.id,
      name: spec.name,
      partnerId: spec.partnerId,
      certified: true,
      certifiedAt: new Date().toISOString(),
      ...spec
    };
    this.devices.set(device.id, device);
    await this.storageManager.put(`oem-device:${device.id}`, device);
    this.emit('device:certified', device);
    return device;
  }
  
  async listPartners() {
    return Array.from(this.partners.values());
  }
  
  async listDevices(filters = {}) {
    let devices = Array.from(this.devices.values());
    if (filters.partnerId) devices = devices.filter(d => d.partnerId === filters.partnerId);
    if (filters.certified !== undefined) devices = devices.filter(d => d.certified === filters.certified);
    return devices;
  }
}

export function getOEMManager() {
  if (!global.oemManagerInstance) {
    global.oemManagerInstance = new OEMManager();
  }
  return global.oemManagerInstance;
}

