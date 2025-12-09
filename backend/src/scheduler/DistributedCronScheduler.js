/**
 * Distributed Cron Scheduler - Leader runs cron, standby nodes mirror schedule
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import cron from 'node-cron';
import crypto from 'crypto';

export class DistributedCronScheduler extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.clusterManager = null;
    this.scheduledJobs = new Map(); // jobId -> { task, schedule, tenant, handler, metadata }
    this.heartbeatInterval = null;
    this.heartbeatTimeout = config.heartbeatTimeout || 10000; // 10 seconds
    this.lastHeartbeat = null;
    this.isLeader = false;
    this.leaderId = null;
    this.failoverTimer = null;
    this.initialized = false;
    this.executionLocks = new Map(); // jobId -> execution timestamp (for duplicate prevention)
  }

  /**
   * Initialize scheduler
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Check if cluster is enabled
    try {
      const config = await this.storageManager.get('config') || {};
      if (config.cluster?.enabled) {
        const { getClusterManager } = await import('../cluster/ClusterManager.js');
        this.clusterManager = getClusterManager();
        
        // Listen to leader changes
        this.clusterManager.on('leader-changed', ({ leaderId, isLeader }) => {
          this.handleLeadershipChange(leaderId, isLeader);
        });

        // Check current leader status
        this.isLeader = this.clusterManager.isLeader;
        this.leaderId = this.clusterManager.leader;

        // Start heartbeat monitoring
        this.startHeartbeatMonitoring();
      } else {
        // No cluster, this node is always leader
        this.isLeader = true;
        this.leaderId = 'local';
      }
    } catch (err) {
      console.warn('Cluster not available, running in standalone mode:', err.message);
      this.isLeader = true;
      this.leaderId = 'local';
    }

    // Load scheduled jobs
    await this.loadScheduledJobs();

    // Start jobs if leader
    if (this.isLeader) {
      await this.startAllJobs();
    }

    this.initialized = true;
    console.log('✓ Distributed cron scheduler initialized');
  }

  /**
   * Handle leadership change
   */
  async handleLeadershipChange(leaderId, isLeader) {
    const wasLeader = this.isLeader;
    this.isLeader = isLeader;
    this.leaderId = leaderId;

    if (isLeader && !wasLeader) {
      // Became leader - start all jobs
      console.log('✓ Became leader, starting scheduled jobs');
      await this.startAllJobs();
      this.emit('became-leader');
    } else if (!isLeader && wasLeader) {
      // Lost leadership - stop all jobs
      console.log('⚠ Lost leadership, stopping scheduled jobs');
      await this.stopAllJobs();
      this.emit('lost-leadership');
    }
  }

  /**
   * Start heartbeat monitoring
   */
  startHeartbeatMonitoring() {
    // Monitor leader heartbeat
    this.heartbeatInterval = setInterval(() => {
      this.checkLeaderHeartbeat();
    }, 2000); // Check every 2 seconds
  }

  /**
   * Check leader heartbeat
   */
  async checkLeaderHeartbeat() {
    if (this.isLeader) {
      // We are leader, update heartbeat
      this.lastHeartbeat = Date.now();
      await this.storageManager.put('scheduler:leader:heartbeat', {
        leaderId: this.leaderId,
        timestamp: this.lastHeartbeat
      });
      return;
    }

    // Check if leader is still alive
    const heartbeat = await this.storageManager.get('scheduler:leader:heartbeat');
    
    if (heartbeat) {
      const timeSinceHeartbeat = Date.now() - heartbeat.timestamp;
      
      if (timeSinceHeartbeat > this.heartbeatTimeout) {
        // Leader appears dead, trigger failover
        console.warn(`⚠ Leader heartbeat timeout (${timeSinceHeartbeat}ms), triggering failover`);
        await this.triggerFailover();
      } else {
        this.lastHeartbeat = heartbeat.timestamp;
      }
    } else {
      // No heartbeat found, check if we should become leader
      if (this.clusterManager && this.clusterManager.isLeader) {
        // Cluster manager says we're leader, but no heartbeat - initialize
        this.isLeader = true;
        this.leaderId = this.clusterManager.nodeId;
        await this.startAllJobs();
      }
    }
  }

  /**
   * Trigger failover
   */
  async triggerFailover() {
    if (this.isLeader) {
      return; // Already leader
    }

    // Check if cluster manager says we should be leader
    if (this.clusterManager && this.clusterManager.isLeader) {
      console.log('✓ Failover: Becoming leader');
      this.isLeader = true;
      this.leaderId = this.clusterManager.nodeId;
      await this.startAllJobs();
      this.emit('failover', { newLeader: this.leaderId });
    }
  }

  /**
   * Load scheduled jobs from storage
   */
  async loadScheduledJobs() {
    try {
      const jobs = await this.storageManager.get('scheduler:jobs') || {};
      
      for (const [jobId, jobData] of Object.entries(jobs)) {
        this.scheduledJobs.set(jobId, {
          ...jobData,
          task: null // Will be created when started
        });
      }

      console.log(`✓ Loaded ${this.scheduledJobs.size} scheduled jobs`);
    } catch (err) {
      console.warn('Failed to load scheduled jobs:', err.message);
    }
  }

  /**
   * Save scheduled jobs to storage
   */
  async saveScheduledJobs() {
    const jobs = {};
    for (const [jobId, jobData] of this.scheduledJobs.entries()) {
      // Don't save the task (it's not serializable)
      const { task, ...serializableData } = jobData;
      jobs[jobId] = serializableData;
    }
    await this.storageManager.put('scheduler:jobs', jobs);
  }

  /**
   * Create a scheduled job
   */
  async createJob(jobId, schedule, handler, options = {}) {
    await this.initialize();

    const {
      tenant = 'default',
      description = '',
      enabled = true,
      metadata = {}
    } = options;

    // Validate cron expression
    if (!cron.validate(schedule)) {
      throw new Error(`Invalid cron expression: ${schedule}`);
    }

    // Check for duplicates
    if (this.scheduledJobs.has(jobId)) {
      throw new Error(`Job ${jobId} already exists`);
    }

    const jobData = {
      jobId,
      schedule,
      handler: handler.toString(), // Store handler as string (will need to be recreated)
      tenant,
      description,
      enabled,
      metadata,
      createdAt: new Date().toISOString(),
      task: null
    };

    this.scheduledJobs.set(jobId, jobData);
    await this.saveScheduledJobs();

    // Start job if leader and enabled
    if (this.isLeader && enabled) {
      await this.startJob(jobId);
    }

    this.emit('job-created', { jobId });

    return jobData;
  }

  /**
   * Start a specific job
   */
  async startJob(jobId) {
    const jobData = this.scheduledJobs.get(jobId);
    if (!jobData) {
      throw new Error(`Job ${jobId} not found`);
    }

    if (jobData.task) {
      // Already started
      return;
    }

    if (!jobData.enabled) {
      return;
    }

    // Create cron task
    const task = cron.schedule(jobData.schedule, async () => {
      await this.executeJob(jobId);
    }, {
      scheduled: true,
      timezone: 'UTC'
    });

    jobData.task = task;
    this.scheduledJobs.set(jobId, jobData);

    this.emit('job-started', { jobId });
  }

  /**
   * Stop a specific job
   */
  async stopJob(jobId) {
    const jobData = this.scheduledJobs.get(jobId);
    if (!jobData) {
      return;
    }

    if (jobData.task) {
      jobData.task.stop();
      jobData.task = null;
      this.scheduledJobs.set(jobId, jobData);
    }

    this.emit('job-stopped', { jobId });
  }

  /**
   * Execute a job
   */
  async executeJob(jobId) {
    if (!this.isLeader) {
      return; // Only leader executes jobs
    }

    const jobData = this.scheduledJobs.get(jobId);
    if (!jobData || !jobData.enabled) {
      return;
    }

    // Duplicate prevention: check if job was executed recently (within same minute)
    const now = Date.now();
    const lastExecution = this.executionLocks.get(jobId);
    const minuteMs = 60 * 1000;
    
    if (lastExecution && (now - lastExecution) < minuteMs) {
      // Job was executed in the same minute, skip to prevent duplicates
      console.warn(`⚠ Skipping duplicate execution of job ${jobId}`);
      return;
    }

    this.executionLocks.set(jobId, now);

    try {
      // Execute handler
      // Note: In a real implementation, handlers would be stored as code or function references
      // For now, we'll emit an event that can be handled by the API layer
      this.emit('job-execute', {
        jobId,
        schedule: jobData.schedule,
        tenant: jobData.tenant,
        metadata: jobData.metadata
      });

      // Store execution log
      await this.logExecution(jobId, { success: true });

      this.emit('job-executed', { jobId, success: true });
    } catch (err) {
      console.error(`Error executing job ${jobId}:`, err);
      await this.logExecution(jobId, { success: false, error: err.message });
      this.emit('job-executed', { jobId, success: false, error: err.message });
    }
  }

  /**
   * Log job execution
   */
  async logExecution(jobId, result) {
    const execution = {
      jobId,
      timestamp: new Date().toISOString(),
      ...result
    };

    const executions = await this.storageManager.get(`scheduler:executions:${jobId}`) || [];
    executions.push(execution);
    
    // Keep only last 100 executions
    if (executions.length > 100) {
      executions.shift();
    }

    await this.storageManager.put(`scheduler:executions:${jobId}`, executions);
  }

  /**
   * Start all jobs
   */
  async startAllJobs() {
    for (const [jobId, jobData] of this.scheduledJobs.entries()) {
      if (jobData.enabled && !jobData.task) {
        await this.startJob(jobId);
      }
    }
  }

  /**
   * Stop all jobs
   */
  async stopAllJobs() {
    for (const [jobId] of this.scheduledJobs.entries()) {
      await this.stopJob(jobId);
    }
  }

  /**
   * Update job
   */
  async updateJob(jobId, updates) {
    await this.initialize();

    const jobData = this.scheduledJobs.get(jobId);
    if (!jobData) {
      throw new Error(`Job ${jobId} not found`);
    }

    // Stop job if running
    if (jobData.task) {
      await this.stopJob(jobId);
    }

    // Update job data
    if (updates.schedule) {
      if (!cron.validate(updates.schedule)) {
        throw new Error(`Invalid cron expression: ${updates.schedule}`);
      }
      jobData.schedule = updates.schedule;
    }

    if (updates.enabled !== undefined) {
      jobData.enabled = updates.enabled;
    }

    if (updates.description !== undefined) {
      jobData.description = updates.description;
    }

    if (updates.metadata !== undefined) {
      jobData.metadata = { ...jobData.metadata, ...updates.metadata };
    }

    this.scheduledJobs.set(jobId, jobData);
    await this.saveScheduledJobs();

    // Start job if leader and enabled
    if (this.isLeader && jobData.enabled) {
      await this.startJob(jobId);
    }

    this.emit('job-updated', { jobId });

    return jobData;
  }

  /**
   * Delete job
   */
  async deleteJob(jobId) {
    await this.initialize();

    const jobData = this.scheduledJobs.get(jobId);
    if (!jobData) {
      throw new Error(`Job ${jobId} not found`);
    }

    // Stop job if running
    await this.stopJob(jobId);

    // Remove job
    this.scheduledJobs.delete(jobId);
    await this.saveScheduledJobs();

    // Clean up execution logs
    await this.storageManager.delete(`scheduler:executions:${jobId}`);

    this.emit('job-deleted', { jobId });

    return { success: true };
  }

  /**
   * List jobs
   */
  async listJobs(tenant = null) {
    await this.initialize();

    let jobs = Array.from(this.scheduledJobs.values());

    if (tenant) {
      jobs = jobs.filter(job => job.tenant === tenant);
    }

    // Add status information
    return jobs.map(job => ({
      ...job,
      running: job.task !== null,
      isLeader: this.isLeader
    }));
  }

  /**
   * Get job
   */
  async getJob(jobId) {
    await this.initialize();

    const jobData = this.scheduledJobs.get(jobId);
    if (!jobData) {
      return null;
    }

    return {
      ...jobData,
      running: jobData.task !== null,
      isLeader: this.isLeader
    };
  }

  /**
   * Get job execution history
   */
  async getJobExecutions(jobId, limit = 50) {
    await this.initialize();

    const executions = await this.storageManager.get(`scheduler:executions:${jobId}`) || [];
    return executions.slice(-limit).reverse(); // Most recent first
  }

  /**
   * Get scheduler status
   */
  async getStatus() {
    await this.initialize();

    return {
      isLeader: this.isLeader,
      leaderId: this.leaderId,
      lastHeartbeat: this.lastHeartbeat,
      totalJobs: this.scheduledJobs.size,
      runningJobs: Array.from(this.scheduledJobs.values()).filter(j => j.task !== null).length,
      enabledJobs: Array.from(this.scheduledJobs.values()).filter(j => j.enabled).length
    };
  }

  /**
   * Cleanup
   */
  async cleanup() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }

    if (this.failoverTimer) {
      clearTimeout(this.failoverTimer);
    }

    await this.stopAllJobs();
  }
}

// Singleton instance
let distributedCronSchedulerInstance = null;

export function getDistributedCronScheduler() {
  if (!distributedCronSchedulerInstance) {
    distributedCronSchedulerInstance = new DistributedCronScheduler();
  }
  return distributedCronSchedulerInstance;
}

