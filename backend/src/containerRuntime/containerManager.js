/**
 * Container Manager - Manages container lifecycle and operations
 */

import { ContainerProcess } from './containerProcess.js';
import { getContainerRegistry } from './containerRegistry.js';
import { getBillingMeter } from '../billing/billingMeter.js';
import { EventEmitter } from 'events';
import crypto from 'crypto';

export class ContainerManager extends EventEmitter {
  constructor() {
    super();
    this.registry = getContainerRegistry();
    this.runningContainers = new Map(); // containerId -> ContainerProcess
    this.sandboxBasePath = './data/containers';
  }

  /**
   * Initialize container manager
   */
  async initialize() {
    await this.registry.initialize();
    console.log('✓ Container manager initialized');
  }

  /**
   * Create a new container
   * @param {object} config - Container configuration
   * @returns {Promise<object>} - Created container
   */
  async createContainer(config) {
    const {
      name,
      image,
      command,
      env = {},
      workingDir,
      tenant = 'default',
      resourceLimits = {}
    } = config;

    // Generate container ID
    const id = `container-${crypto.randomBytes(8).toString('hex')}`;

    // Register container
    const container = await this.registry.register({
      id,
      name: name || id,
      image,
      command,
      env,
      workingDir,
      tenant,
      resourceLimits,
      status: 'created'
    });

    this.emit('container:created', container);

    return container;
  }

  /**
   * Start a container
   * @param {string} id - Container ID
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Started container info
   */
  async startContainer(id, tenant = 'default') {
    // Check if already running
    if (this.runningContainers.has(id)) {
      const process = this.runningContainers.get(id);
      const status = process.getStatus();
      if (status.status === 'running') {
        throw new Error(`Container ${id} is already running`);
      }
    }

    // Get container info
    const container = await this.registry.get(id, tenant);
    if (!container) {
      throw new Error(`Container ${id} not found`);
    }

    // Create container process
    const containerProcess = new ContainerProcess(container, this.sandboxBasePath);
    
    // Set up event handlers
    containerProcess.on('exit', (code, signal) => {
      // Record container stop for billing
      const billingMeter = getBillingMeter();
      billingMeter.recordContainerStop(id, tenant);
      
      this.runningContainers.delete(id);
      this.registry.update(id, tenant, {
        status: 'stopped',
        stoppedAt: new Date().toISOString(),
        exitCode: code,
        exitSignal: signal
      });
      this.emit('container:stopped', { id, code, signal });
    });

    containerProcess.on('error', (err) => {
      this.emit('container:error', { id, error: err });
    });

    // Start the process
    const startInfo = await containerProcess.start();
    
    // Store running container
    this.runningContainers.set(id, containerProcess);

    // Record container start for billing
    const billingMeter = getBillingMeter();
    billingMeter.recordContainerStart(id, tenant);

    // Update registry
    const updated = await this.registry.update(id, tenant, {
      status: 'running',
      pid: startInfo.pid,
      startedAt: startInfo.startedAt
    });

    this.emit('container:started', updated);

    return updated;
  }

  /**
   * Stop a container
   * @param {string} id - Container ID
   * @param {string} tenant - Tenant identifier
   * @param {number} timeout - Stop timeout in ms
   * @returns {Promise<object>} - Stop result
   */
  async stopContainer(id, tenant = 'default', timeout = 5000) {
    const containerProcess = this.runningContainers.get(id);
    
    if (!containerProcess) {
      // Container not running, but update status anyway
      await this.registry.update(id, tenant, {
        status: 'stopped',
        stoppedAt: new Date().toISOString()
      });
      return { status: 'stopped', message: 'Container was not running' };
    }

    // Stop the process
    const stopResult = await containerProcess.stop(timeout);
    
    // Record container stop for billing
    const billingMeter = getBillingMeter();
    billingMeter.recordContainerStop(id, tenant);
    
    // Remove from running containers
    this.runningContainers.delete(id);

    // Update registry
    await this.registry.update(id, tenant, {
      status: 'stopped',
      stoppedAt: new Date().toISOString()
    });

    this.emit('container:stopped', { id, ...stopResult });

    return stopResult;
  }

  /**
   * Restart a container
   * @param {string} id - Container ID
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Restarted container
   */
  async restartContainer(id, tenant = 'default') {
    await this.stopContainer(id, tenant);
    await new Promise(resolve => setTimeout(resolve, 1000));
    return await this.startContainer(id, tenant);
  }

  /**
   * Delete a container
   * @param {string} id - Container ID
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<boolean>} - True if deleted
   */
  async deleteContainer(id, tenant = 'default') {
    // Stop if running
    if (this.runningContainers.has(id)) {
      await this.stopContainer(id, tenant);
    }

    // Delete from registry
    const deleted = await this.registry.delete(id, tenant);

    if (deleted) {
      this.emit('container:deleted', { id });
    }

    return deleted;
  }

  /**
   * Get container by ID
   * @param {string} id - Container ID
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object|null>} - Container or null
   */
  async getContainer(id, tenant = 'default') {
    const container = await this.registry.get(id, tenant);
    
    if (!container) {
      return null;
    }

    // Check if actually running
    const containerProcess = this.runningContainers.get(id);
    if (containerProcess) {
      const status = containerProcess.getStatus();
      if (status.status === 'running') {
        container.status = 'running';
        container.pid = status.pid;
      } else {
        container.status = 'stopped';
        container.pid = null;
      }
    }

    return container;
  }

  /**
   * List all containers for a tenant
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<Array>} - Array of containers
   */
  async listContainers(tenant = 'default') {
    const containers = await this.registry.list(tenant);
    
    // Update status for running containers
    for (const container of containers) {
      const containerProcess = this.runningContainers.get(container.id);
      if (containerProcess) {
        const status = containerProcess.getStatus();
        container.status = status.status;
        container.pid = status.pid;
      }
    }

    return containers;
  }

  /**
   * Get container logs
   * @param {string} id - Container ID
   * @param {string} tenant - Tenant identifier
   * @param {number} limit - Log limit
   * @returns {Promise<Array>} - Container logs
   */
  async getContainerLogs(id, tenant = 'default', limit = 1000) {
    const containerProcess = this.runningContainers.get(id);
    
    if (!containerProcess) {
      return [];
    }

    return containerProcess.getLogs(limit);
  }

  /**
   * Get container stats
   * @param {string} id - Container ID
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Container statistics
   */
  async getContainerStats(id, tenant = 'default') {
    const container = await this.getContainer(id, tenant);
    if (!container) {
      return null;
    }

    const containerProcess = this.runningContainers.get(id);
    
    const stats = {
      id: container.id,
      name: container.name,
      status: container.status,
      pid: container.pid,
      resourceLimits: container.resourceLimits,
      uptime: null,
      memoryUsage: null,
      cpuUsage: null
    };

    if (containerProcess && container.status === 'running') {
      const status = containerProcess.getStatus();
      if (container.startedAt) {
        const uptime = Math.floor((Date.now() - new Date(container.startedAt).getTime()) / 1000);
        stats.uptime = uptime;
      }
      
      // Memory and CPU stats would require process monitoring
      // For now, return basic info
      stats.memoryUsage = 'N/A'; // Would use process.memoryUsage() if available
      stats.cpuUsage = 'N/A'; // Would require CPU monitoring
    }

    return stats;
  }
}

// Singleton instance
let managerInstance = null;

/**
 * Get the global container manager instance
 * @returns {ContainerManager}
 */
export function getContainerManager() {
  if (!managerInstance) {
    managerInstance = new ContainerManager();
  }
  return managerInstance;
}

