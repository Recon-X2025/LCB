/**
 * High Availability Manager
 * Phase 62: High Availability & Failover
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getClusterManager } from '../cluster/ClusterManager.js';

/**
 * High Availability Manager
 * Manages active-passive failover, automatic recovery, and health checks
 */
export class HighAvailabilityManager extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.clusterManager = null;
    this.mode = config.mode || 'active-passive'; // active-passive, active-active
    this.healthCheckInterval = config.healthCheckInterval || 5000; // 5 seconds
    this.failoverTimeout = config.failoverTimeout || 10000; // 10 seconds
    this.healthCheckTimer = null;
    this.isActive = false;
    this.isHealthy = true;
    this.healthStatus = {
      lastCheck: null,
      consecutiveFailures: 0,
      services: {}
    };
    this.replicationEnabled = config.replicationEnabled || true;
  }
  
  /**
   * Initialize HA manager
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    try {
      this.clusterManager = getClusterManager();
    } catch (err) {
      console.warn('Cluster manager not available:', err.message);
    }
    
    // Load HA state
    await this.loadHAState();
    
    // Start health checks
    await this.startHealthChecks();
    
    console.log('✓ High Availability Manager initialized');
  }
  
  /**
   * Load HA state from storage
   */
  async loadHAState() {
    try {
      const state = await this.storageManager.get('ha:state');
      if (state) {
        this.isActive = state.isActive || false;
        this.healthStatus = state.healthStatus || this.healthStatus;
      }
    } catch (err) {
      console.warn('Failed to load HA state:', err.message);
    }
  }
  
  /**
   * Save HA state to storage
   */
  async saveHAState() {
    try {
      await this.storageManager.put('ha:state', {
        isActive: this.isActive,
        healthStatus: this.healthStatus,
        lastUpdated: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Failed to save HA state:', err.message);
    }
  }
  
  /**
   * Start health checks
   */
  async startHealthChecks() {
    if (this.healthCheckTimer) {
      return;
    }
    
    this.healthCheckTimer = setInterval(() => {
      this.performHealthCheck().catch(err => {
        console.error('Health check error:', err);
      });
    }, this.healthCheckInterval);
    
    // Perform initial health check
    await this.performHealthCheck();
  }
  
  /**
   * Stop health checks
   */
  async stopHealthChecks() {
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }
  }
  
  /**
   * Perform health check
   */
  async performHealthCheck() {
    const checks = {
      storage: await this.checkStorageHealth(),
      cluster: await this.checkClusterHealth(),
      services: await this.checkServicesHealth()
    };
    
    const allHealthy = Object.values(checks).every(check => check.healthy);
    
    this.healthStatus.lastCheck = new Date().toISOString();
    this.healthStatus.services = checks;
    
    if (!allHealthy) {
      this.healthStatus.consecutiveFailures++;
      
      if (this.healthStatus.consecutiveFailures >= 3) {
        this.isHealthy = false;
        this.emit('health:degraded', { checks });
        
        // Trigger failover if in active-passive mode
        if (this.mode === 'active-passive' && this.isActive) {
          await this.triggerFailover();
        }
      }
    } else {
      this.healthStatus.consecutiveFailures = 0;
      this.isHealthy = true;
    }
    
    await this.saveHAState();
    
    return {
      healthy: allHealthy,
      checks,
      timestamp: this.healthStatus.lastCheck
    };
  }
  
  /**
   * Check storage health
   */
  async checkStorageHealth() {
    try {
      const testKey = `ha:health-check:${Date.now()}`;
      await this.storageManager.put(testKey, { timestamp: Date.now() });
      const value = await this.storageManager.get(testKey);
      await this.storageManager.delete(testKey);
      
      return {
        healthy: value !== null,
        latency: Date.now() - (value?.timestamp || 0)
      };
    } catch (err) {
      return {
        healthy: false,
        error: err.message
      };
    }
  }
  
  /**
   * Check cluster health
   */
  async checkClusterHealth() {
    if (!this.clusterManager) {
      return { healthy: true, message: 'Cluster not enabled' };
    }
    
    try {
      const nodes = this.clusterManager.getNodes();
      const activeNodes = nodes.filter(n => n.status === 'active');
      
      return {
        healthy: activeNodes.length > 0,
        totalNodes: nodes.length,
        activeNodes: activeNodes.length
      };
    } catch (err) {
      return {
        healthy: false,
        error: err.message
      };
    }
  }
  
  /**
   * Check services health
   */
  async checkServicesHealth() {
    // Check critical services
    const services = ['storage', 'compute', 'api'];
    const results = {};
    
    for (const service of services) {
      try {
        // Simple health check - in production, this would check actual service endpoints
        results[service] = { healthy: true };
      } catch (err) {
        results[service] = { healthy: false, error: err.message };
      }
    }
    
    return {
      healthy: Object.values(results).every(r => r.healthy),
      services: results
    };
  }
  
  /**
   * Trigger failover
   */
  async triggerFailover() {
    console.log('Triggering failover...');
    
    this.emit('failover:triggered', {
      timestamp: new Date().toISOString(),
      reason: 'health check failures'
    });
    
    // In active-passive mode, deactivate this node
    if (this.mode === 'active-passive') {
      await this.deactivate();
    }
    
    // Attempt automatic recovery
    setTimeout(() => {
      this.attemptRecovery().catch(err => {
        console.error('Recovery attempt failed:', err);
      });
    }, this.failoverTimeout);
  }
  
  /**
   * Activate node (make it active)
   */
  async activate() {
    if (this.isActive) {
      return { success: true, message: 'Already active' };
    }
    
    // Perform health check before activation
    const health = await this.performHealthCheck();
    if (!health.healthy) {
      throw new Error('Cannot activate: node is unhealthy');
    }
    
    this.isActive = true;
    await this.saveHAState();
    
    this.emit('node:activated', {
      timestamp: new Date().toISOString()
    });
    
    return {
      success: true,
      message: 'Node activated',
      health
    };
  }
  
  /**
   * Deactivate node (make it passive)
   */
  async deactivate() {
    if (!this.isActive) {
      return { success: true, message: 'Already passive' };
    }
    
    this.isActive = false;
    await this.saveHAState();
    
    this.emit('node:deactivated', {
      timestamp: new Date().toISOString()
    });
    
    return {
      success: true,
      message: 'Node deactivated'
    };
  }
  
  /**
   * Attempt automatic recovery
   */
  async attemptRecovery() {
    console.log('Attempting automatic recovery...');
    
    // Perform health check
    const health = await this.performHealthCheck();
    
    if (health.healthy) {
      // Recovery successful
      this.isHealthy = true;
      this.healthStatus.consecutiveFailures = 0;
      
      // In active-passive mode, can become active again
      if (this.mode === 'active-passive' && !this.isActive) {
        await this.activate();
      }
      
      this.emit('recovery:successful', {
        timestamp: new Date().toISOString(),
        health
      });
      
      return {
        success: true,
        message: 'Recovery successful',
        health
      };
    }
    
    this.emit('recovery:failed', {
      timestamp: new Date().toISOString(),
      health
    });
    
    return {
      success: false,
      message: 'Recovery failed: node still unhealthy',
      health
    };
  }
  
  /**
   * Get HA status
   */
  async getStatus() {
    const health = await this.performHealthCheck();
    
    return {
      mode: this.mode,
      isActive: this.isActive,
      isHealthy: this.isHealthy,
      health,
      replicationEnabled: this.replicationEnabled,
      uptime: this.calculateUptime()
    };
  }
  
  /**
   * Calculate uptime
   */
  calculateUptime() {
    // Simplified - in production, track actual start time
    return {
      since: this.healthStatus.lastCheck || new Date().toISOString(),
      consecutiveFailures: this.healthStatus.consecutiveFailures
    };
  }
  
  /**
   * Enable replication
   */
  async enableReplication() {
    this.replicationEnabled = true;
    await this.saveHAState();
    
    this.emit('replication:enabled');
    
    return { success: true, message: 'Replication enabled' };
  }
  
  /**
   * Disable replication
   */
  async disableReplication() {
    this.replicationEnabled = false;
    await this.saveHAState();
    
    this.emit('replication:disabled');
    
    return { success: true, message: 'Replication disabled' };
  }
}

// Singleton instance
let haManagerInstance = null;

export function getHAManager(config = {}) {
  if (!haManagerInstance) {
    haManagerInstance = new HighAvailabilityManager(config);
  }
  return haManagerInstance;
}

