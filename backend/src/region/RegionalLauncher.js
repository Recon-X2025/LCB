/**
 * Regional Launcher
 * Phases 80-81: Regional Launches
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class RegionalLauncher extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.regions = new Map();
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    await this.loadRegions();
    console.log('✓ Regional Launcher initialized');
  }
  
  async loadRegions() {
    try {
      const keys = await this.storageManager.list('regional-launch:');
      for (const key of keys) {
        const region = await this.storageManager.get(key);
        if (region) this.regions.set(region.id, region);
      }
    } catch (err) {
      console.warn('Failed to load regions:', err.message);
    }
  }
  
  async launchRegion(spec) {
    const region = {
      id: spec.id, // apac, eu
      name: spec.name,
      dataCenters: spec.dataCenters || [],
      deployments: 0,
      targetDeployments: spec.targetDeployments || 100,
      launched: false,
      createdAt: new Date().toISOString(),
      ...spec
    };
    this.regions.set(region.id, region);
    await this.storageManager.put(`regional-launch:${region.id}`, region);
    this.emit('region:launched', region);
    return region;
  }
  
  async updateDeploymentCount(regionId, count) {
    const region = this.regions.get(regionId);
    if (region) {
      region.deployments = count;
      if (count >= region.targetDeployments) {
        region.launched = true;
      }
      await this.storageManager.put(`regional-launch:${region.id}`, region);
    }
    return region;
  }
  
  async listRegions() {
    return Array.from(this.regions.values());
  }
}

export function getRegionalLauncher() {
  if (!global.regionalLauncherInstance) {
    global.regionalLauncherInstance = new RegionalLauncher();
  }
  return global.regionalLauncherInstance;
}

