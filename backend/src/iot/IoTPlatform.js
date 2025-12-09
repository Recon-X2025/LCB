/**
 * IoT Integration Platform
 * Phase 83: IoT Integration Platform
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class IoTPlatform extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.devices = new Map();
    this.mqttBroker = null;
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    await this.loadDevices();
    console.log('✓ IoT Platform initialized');
  }
  
  async loadDevices() {
    try {
      const keys = await this.storageManager.list('iot-device:');
      for (const key of keys) {
        const device = await this.storageManager.get(key);
        if (device) this.devices.set(device.id, device);
      }
    } catch (err) {
      console.warn('Failed to load IoT devices:', err.message);
    }
  }
  
  async registerDevice(spec) {
    const device = {
      id: spec.id,
      name: spec.name,
      type: spec.type,
      protocol: spec.protocol || 'mqtt',
      telemetry: spec.telemetry || {},
      createdAt: new Date().toISOString(),
      ...spec
    };
    this.devices.set(device.id, device);
    await this.storageManager.put(`iot-device:${device.id}`, device);
    this.emit('device:registered', device);
    return device;
  }
  
  async listDevices() {
    return Array.from(this.devices.values());
  }
  
  async getDeviceCount() {
    return this.devices.size;
  }
}

export function getIoTPlatform() {
  if (!global.iotPlatformInstance) {
    global.iotPlatformInstance = new IoTPlatform();
  }
  return global.iotPlatformInstance;
}

