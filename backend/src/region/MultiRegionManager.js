/**
 * Multi-Region Manager
 * Phase 71: Multi-Region Deployment
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class MultiRegionManager extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.regions = new Map();
    this.currentRegion = null;
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    await this.loadRegions();
    console.log('✓ Multi-Region Manager initialized');
  }
  
  async loadRegions() {
    try {
      const keys = await this.storageManager.list('region:');
      for (const key of keys) {
        const region = await this.storageManager.get(key);
        if (region) this.regions.set(region.id, region);
      }
    } catch (err) {
      console.warn('Failed to load regions:', err.message);
    }
  }
  
  async createRegion(spec) {
    const region = {
      id: spec.id,
      name: spec.name,
      location: spec.location,
      dataResidency: spec.dataResidency || true,
      enabled: true,
      createdAt: new Date().toISOString()
    };
    this.regions.set(region.id, region);
    await this.storageManager.put(`region:${region.id}`, region);
    this.emit('region:created', region);
    return region;
  }
  
  async setCurrentRegion(regionId) {
    this.currentRegion = regionId;
    await this.storageManager.put('region:current', regionId);
    this.emit('region:changed', { regionId });
    return { success: true, regionId };
  }
  
  async listRegions() {
    return Array.from(this.regions.values());
  }
}

export function getMultiRegionManager() {
  if (!global.multiRegionManagerInstance) {
    global.multiRegionManagerInstance = new MultiRegionManager();
  }
  return global.multiRegionManagerInstance;
}

