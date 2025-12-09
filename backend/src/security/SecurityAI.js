/**
 * Advanced Security AI
 * Phase 96: Advanced Security AI
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class SecurityAI extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.threats = new Map();
    this.detections = 0;
    this.truePositives = 0;
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    console.log('✓ Security AI initialized');
  }
  
  async detectThreat(anomaly) {
    const threat = {
      id: `threat-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      type: anomaly.type,
      severity: anomaly.severity,
      detectedAt: new Date().toISOString(),
      ...anomaly
    };
    this.threats.set(threat.id, threat);
    this.detections++;
    await this.storageManager.put(`security-threat:${threat.id}`, threat);
    this.emit('threat:detected', threat);
    return threat;
  }
  
  async confirmThreat(threatId, confirmed) {
    const threat = this.threats.get(threatId);
    if (threat) {
      threat.confirmed = confirmed;
      if (confirmed) this.truePositives++;
      await this.storageManager.put(`security-threat:${threat.id}`, threat);
    }
    return threat;
  }
  
  async getAccuracy() {
    return this.detections > 0 ? (this.truePositives / this.detections) * 100 : 0;
  }
}

export function getSecurityAI() {
  if (!global.securityAIInstance) {
    global.securityAIInstance = new SecurityAI();
  }
  return global.securityAIInstance;
}

