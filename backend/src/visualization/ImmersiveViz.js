/**
 * Immersive Visualization
 * Phase 95: Immersive Visualization
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class ImmersiveViz extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.dashboards = new Map();
    this.supportedDevices = ['vr', 'ar'];
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    console.log('✓ Immersive Visualization initialized');
  }
  
  async createDashboard(spec) {
    const dashboard = {
      id: `dashboard-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: spec.name,
      type: spec.type, // 3d, vr, ar
      data: spec.data || {},
      createdAt: new Date().toISOString(),
      ...spec
    };
    this.dashboards.set(dashboard.id, dashboard);
    await this.storageManager.put(`immersive-dashboard:${dashboard.id}`, dashboard);
    this.emit('dashboard:created', dashboard);
    return dashboard;
  }
  
  async getSupportedDevices() {
    return this.supportedDevices;
  }
}

export function getImmersiveViz() {
  if (!global.immersiveVizInstance) {
    global.immersiveVizInstance = new ImmersiveViz();
  }
  return global.immersiveVizInstance;
}

