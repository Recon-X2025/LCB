/**
 * Federated Job Scheduler
 * Distributes and executes batch tasks across edge nodes
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getClusterManager } from '../cluster/clusterManager.js';

/**
 * Federated Job Scheduler
 * Manages job distribution and execution across edge nodes
 */
export class FederatedJobScheduler extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.clusterManager = null;
    this.jobs = new Map(); // jobId -> job
    this.nodeAssignments = new Map(); // nodeId -> [jobIds]
    this.scheduleInterval = config.scheduleInterval || 5000; // 5 seconds
    this.scheduleTimer = null;
    this.isRunning = false;
  }
  
  /**
   * Initialize scheduler
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    this.clusterManager = getClusterManager();
    await this.clusterManager.initialize();
    
    // Load existing jobs
    await this.loadJobs();
    
    console.log('✓ Federated job scheduler initialized');
  }
  
  /**
   * Start scheduler
   */
  async start() {
    if (this.isRunning) {
      return;
    }
    
    this.isRunning = true;
    this.scheduleTimer = setInterval(() => {
      this.scheduleJobs().catch(err => {
        console.error('Schedule error:', err);
      });
    }, this.scheduleInterval);
    
    // Initial schedule
    await this.scheduleJobs();
    
    console.log('✓ Federated job scheduler started');
  }
  
  /**
   * Stop scheduler
   */
  async stop() {
    if (!this.isRunning) {
      return;
    }
    
    this.isRunning = false;
    if (this.scheduleTimer) {
      clearInterval(this.scheduleTimer);
      this.scheduleTimer = null;
    }
    
    console.log('✓ Federated job scheduler stopped');
  }
  
  /**
   * Load jobs from storage
   */
  async loadJobs() {
    try {
      const jobKeys = await this.storageManager.list('federated-job:');
      for (const key of jobKeys) {
        const job = await this.storageManager.get(key);
        if (job) {
          this.jobs.set(job.id, job);
        }
      }
    } catch (err) {
      console.warn('Failed to load jobs:', err.message);
    }
  }
  
  /**
   * Save job to storage
   */
  async saveJob(job) {
    await this.storageManager.put(`federated-job:${job.id}`, job);
  }
  
  /**
   * Create a new job
   */
  async createJob(jobSpec) {
    const {
      name,
      type,
      schedule,
      task,
      nodes = [],
      maxRetries = 3,
      timeout = 3600000, // 1 hour
      metadata = {}
    } = jobSpec;
    
    if (!name || !type || !task) {
      throw new Error('Job name, type, and task are required');
    }
    
    const job = {
      id: `job-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name,
      type,
      schedule,
      task,
      nodes,
      maxRetries,
      timeout,
      metadata,
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      executions: [],
      retryCount: 0
    };
    
    this.jobs.set(job.id, job);
    await this.saveJob(job);
    
    this.emit('job:created', job);
    
    return job;
  }
  
  /**
   * Get job by ID
   */
  async getJob(jobId) {
    return this.jobs.get(jobId) || null;
  }
  
  /**
   * List jobs
   */
  async listJobs(filters = {}) {
    let jobs = Array.from(this.jobs.values());
    
    if (filters.status) {
      jobs = jobs.filter(j => j.status === filters.status);
    }
    
    if (filters.type) {
      jobs = jobs.filter(j => j.type === filters.type);
    }
    
    if (filters.nodeId) {
      jobs = jobs.filter(j => j.nodes.includes(filters.nodeId));
    }
    
    return jobs;
  }
  
  /**
   * Update job
   */
  async updateJob(jobId, updates) {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }
    
    Object.assign(job, updates, {
      updatedAt: new Date().toISOString()
    });
    
    await this.saveJob(job);
    this.emit('job:updated', job);
    
    return job;
  }
  
  /**
   * Delete job
   */
  async deleteJob(jobId) {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }
    
    this.jobs.delete(jobId);
    await this.storageManager.delete(`federated-job:${jobId}`);
    
    this.emit('job:deleted', job);
    
    return job;
  }
  
  /**
   * Schedule jobs across nodes
   */
  async scheduleJobs() {
    if (!this.isRunning) {
      return;
    }
    
    // Get available nodes
    const nodes = await this.getAvailableNodes();
    
    if (nodes.length === 0) {
      // No nodes available, skip scheduling
      return;
    }
    
    // Get pending and scheduled jobs
    const pendingJobs = Array.from(this.jobs.values()).filter(
      j => j.status === 'pending' || j.status === 'scheduled'
    );
    
    // Schedule jobs
    for (const job of pendingJobs) {
      await this.scheduleJob(job, nodes);
    }
    
    // Check for jobs that need execution
    await this.executeScheduledJobs(nodes);
  }
  
  /**
   * Schedule a single job
   */
  async scheduleJob(job, availableNodes) {
    // Determine target nodes
    let targetNodes = [];
    
    if (job.nodes && job.nodes.length > 0) {
      // Use specified nodes
      targetNodes = availableNodes.filter(n => job.nodes.includes(n.id));
    } else {
      // Distribute across all available nodes
      targetNodes = availableNodes;
    }
    
    if (targetNodes.length === 0) {
      // No target nodes available
      return;
    }
    
    // Update job status
    await this.updateJob(job.id, {
      status: 'scheduled',
      scheduledNodes: targetNodes.map(n => n.id)
    });
    
    // Propagate schedule to nodes
    await this.propagateSchedule(job, targetNodes);
    
    this.emit('job:scheduled', { job, nodes: targetNodes });
  }
  
  /**
   * Propagate schedule to nodes
   */
  async propagateSchedule(job, nodes) {
    const scheduleMessage = {
      type: 'job:schedule',
      jobId: job.id,
      job: {
        id: job.id,
        name: job.name,
        type: job.type,
        task: job.task,
        timeout: job.timeout,
        maxRetries: job.maxRetries,
        metadata: job.metadata
      },
      timestamp: new Date().toISOString()
    };
    
    // Send schedule to each node
    for (const node of nodes) {
      try {
        await this.sendToNode(node.id, scheduleMessage);
      } catch (err) {
        console.warn(`Failed to send schedule to node ${node.id}:`, err.message);
      }
    }
  }
  
  /**
   * Execute scheduled jobs
   */
  async executeScheduledJobs(nodes) {
    const scheduledJobs = Array.from(this.jobs.values()).filter(
      j => j.status === 'scheduled'
    );
    
    for (const job of scheduledJobs) {
      // Check if job should execute based on schedule
      if (this.shouldExecute(job)) {
        await this.executeJob(job, nodes);
      }
    }
  }
  
  /**
   * Check if job should execute
   */
  shouldExecute(job) {
    if (!job.schedule) {
      // No schedule, execute immediately
      return true;
    }
    
    // Parse schedule (cron-like or interval)
    if (job.schedule.type === 'interval') {
      // Interval-based schedule
      const lastExecution = job.executions.length > 0
        ? new Date(job.executions[job.executions.length - 1].startedAt)
        : new Date(job.createdAt);
      
      const interval = job.schedule.interval || 60000; // Default 1 minute
      const nextExecution = new Date(lastExecution.getTime() + interval);
      
      return new Date() >= nextExecution;
    } else if (job.schedule.type === 'cron') {
      // Cron-based schedule (simplified)
      // For now, just check if it's time based on pattern
      // Full cron parsing would require a library
      return true; // Simplified - always execute if scheduled
    }
    
    return true;
  }
  
  /**
   * Execute job on nodes
   */
  async executeJob(job, nodes) {
    const targetNodes = nodes.filter(n => 
      job.scheduledNodes && job.scheduledNodes.includes(n.id)
    );
    
    if (targetNodes.length === 0) {
      return;
    }
    
    // Update job status
    await this.updateJob(job.id, {
      status: 'running'
    });
    
    // Create execution record
    const execution = {
      id: `exec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      jobId: job.id,
      startedAt: new Date().toISOString(),
      nodes: targetNodes.map(n => n.id),
      status: 'running',
      results: []
    };
    
    job.executions.push(execution);
    await this.saveJob(job);
    
    // Execute on each node
    const executionPromises = targetNodes.map(node => 
      this.executeOnNode(job, node, execution.id)
    );
    
    // Wait for all executions (with timeout)
    try {
      const results = await Promise.allSettled(
        executionPromises.map(p => 
          Promise.race([
            p,
            new Promise((_, reject) => 
              setTimeout(() => reject(new Error('Execution timeout')), job.timeout)
            )
          ])
        )
      );
      
      // Collect results
      execution.results = results.map((result, index) => ({
        nodeId: targetNodes[index].id,
        status: result.status === 'fulfilled' ? 'success' : 'failed',
        result: result.status === 'fulfilled' ? result.value : null,
        error: result.status === 'rejected' ? result.reason.message : null
      }));
      
      execution.completedAt = new Date().toISOString();
      execution.status = execution.results.every(r => r.status === 'success')
        ? 'completed'
        : 'failed';
      
      // Update job status
      const allCompleted = execution.status === 'completed';
      await this.updateJob(job.id, {
        status: allCompleted ? 'completed' : 'failed',
        lastExecution: execution
      });
      
      this.emit('job:executed', { job, execution });
    } catch (err) {
      execution.status = 'failed';
      execution.error = err.message;
      execution.completedAt = new Date().toISOString();
      
      await this.updateJob(job.id, {
        status: 'failed',
        lastExecution: execution
      });
      
      this.emit('job:failed', { job, execution, error: err });
    }
  }
  
  /**
   * Execute job on a specific node
   */
  async executeOnNode(job, node, executionId) {
    const executeMessage = {
      type: 'job:execute',
      jobId: job.id,
      executionId,
      task: job.task,
      timeout: job.timeout,
      metadata: job.metadata
    };
    
    // Send execution request to node
    const response = await this.sendToNode(node.id, executeMessage);
    
    return response;
  }
  
  /**
   * Send message to node
   */
  async sendToNode(nodeId, message) {
    // Use cluster manager to send message
    if (this.clusterManager && this.clusterManager.sendMessage) {
      return await this.clusterManager.sendMessage(nodeId, message);
    }
    
    // Fallback: simulate node response
    return await this.simulateNodeExecution(message);
  }
  
  /**
   * Simulate node execution (for testing)
   */
  async simulateNodeExecution(message) {
    // Simulate execution delay
    await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 200));
    
    // Execute task
    const { task } = message;
    
    if (task.type === 'function') {
      // Execute function task
      return {
        success: true,
        result: `Executed function: ${task.function}`,
        nodeId: message.nodeId || 'simulated-node',
        executionTime: Math.random() * 1000
      };
    } else if (task.type === 'script') {
      // Execute script task
      return {
        success: true,
        result: `Executed script: ${task.script}`,
        nodeId: message.nodeId || 'simulated-node',
        executionTime: Math.random() * 1000
      };
    } else if (task.type === 'command') {
      // Execute command task
      return {
        success: true,
        result: `Executed command: ${task.command}`,
        nodeId: message.nodeId || 'simulated-node',
        executionTime: Math.random() * 1000
      };
    }
    
    return {
      success: true,
      result: 'Task executed',
      nodeId: message.nodeId || 'simulated-node',
      executionTime: Math.random() * 1000
    };
  }
  
  /**
   * Get available nodes
   */
  async getAvailableNodes() {
    if (this.clusterManager && this.clusterManager.getNodes) {
      const nodes = await this.clusterManager.getNodes();
      return nodes.filter(n => n.status === 'online');
    }
    
    // Fallback: return simulated nodes
    return [
      { id: 'node-1', status: 'online', type: 'edge' },
      { id: 'node-2', status: 'online', type: 'edge' },
      { id: 'node-3', status: 'online', type: 'edge' }
    ];
  }
  
  /**
   * Get job execution history
   */
  async getJobHistory(jobId) {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }
    
    return job.executions || [];
  }
  
  /**
   * Retry failed job
   */
  async retryJob(jobId) {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }
    
    if (job.retryCount >= job.maxRetries) {
      throw new Error(`Job ${jobId} has exceeded max retries`);
    }
    
    await this.updateJob(jobId, {
      status: 'pending',
      retryCount: job.retryCount + 1
    });
    
    return job;
  }
}

// Singleton instance
let schedulerInstance = null;

export function getFederatedJobScheduler(config = {}) {
  if (!schedulerInstance) {
    schedulerInstance = new FederatedJobScheduler(config);
  }
  return schedulerInstance;
}

