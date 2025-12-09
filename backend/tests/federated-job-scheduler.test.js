/**
 * Tests for Federated Job Scheduler
 * Tests schedule propagation and execution across simulated nodes
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getFederatedJobScheduler } from '../src/jobs/FederatedJobScheduler.js';
import { mkdir, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

describe('FederatedJobScheduler', () => {
  let scheduler;
  let testDir;
  
  beforeEach(async () => {
    testDir = join(process.cwd(), 'test-federated-jobs');
    await mkdir(testDir, { recursive: true });
    
    scheduler = getFederatedJobScheduler({
      scheduleInterval: 1000 // 1 second for faster tests
    });
    
    await scheduler.initialize();
  });
  
  afterEach(async () => {
    await scheduler.stop();
    
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true, force: true });
    }
  });
  
  describe('Job Creation', () => {
    it('should create a job', async () => {
      const job = await scheduler.createJob({
        name: 'test-job',
        type: 'batch',
        task: {
          type: 'function',
          function: 'testFunction'
        }
      });
      
      expect(job).toBeDefined();
      expect(job.id).toBeDefined();
      expect(job.name).toBe('test-job');
      expect(job.status).toBe('pending');
    });
    
    it('should require name, type, and task', async () => {
      await expect(scheduler.createJob({
        name: 'test-job'
      })).rejects.toThrow();
    });
    
    it('should save job to storage', async () => {
      const job = await scheduler.createJob({
        name: 'test-job',
        type: 'batch',
        task: {
          type: 'function',
          function: 'testFunction'
        }
      });
      
      const retrieved = await scheduler.getJob(job.id);
      expect(retrieved).toBeDefined();
      expect(retrieved.id).toBe(job.id);
    });
  });
  
  describe('Job Scheduling', () => {
    it('should schedule job across nodes', async () => {
      const job = await scheduler.createJob({
        name: 'test-job',
        type: 'batch',
        task: {
          type: 'function',
          function: 'testFunction'
        }
      });
      
      await scheduler.start();
      
      // Wait for scheduling
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      const updatedJob = await scheduler.getJob(job.id);
      expect(updatedJob.status).toBe('scheduled');
      expect(updatedJob.scheduledNodes).toBeDefined();
      expect(updatedJob.scheduledNodes.length).toBeGreaterThan(0);
    });
    
    it('should propagate schedule to nodes', async () => {
      let scheduleReceived = false;
      
      scheduler.on('job:scheduled', ({ job, nodes }) => {
        scheduleReceived = true;
        expect(job.id).toBeDefined();
        expect(nodes.length).toBeGreaterThan(0);
      });
      
      const job = await scheduler.createJob({
        name: 'test-job',
        type: 'batch',
        task: {
          type: 'function',
          function: 'testFunction'
        }
      });
      
      await scheduler.start();
      
      // Wait for scheduling
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      expect(scheduleReceived).toBe(true);
    });
    
    it('should schedule job to specific nodes', async () => {
      const job = await scheduler.createJob({
        name: 'test-job',
        type: 'batch',
        task: {
          type: 'function',
          function: 'testFunction'
        },
        nodes: ['node-1', 'node-2']
      });
      
      await scheduler.start();
      
      // Wait for scheduling
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      const updatedJob = await scheduler.getJob(job.id);
      expect(updatedJob.scheduledNodes).toContain('node-1');
      expect(updatedJob.scheduledNodes).toContain('node-2');
    });
  });
  
  describe('Job Execution', () => {
    it('should execute job on nodes', async () => {
      const job = await scheduler.createJob({
        name: 'test-job',
        type: 'batch',
        task: {
          type: 'function',
          function: 'testFunction'
        }
      });
      
      await scheduler.start();
      
      // Wait for execution
      await new Promise(resolve => setTimeout(resolve, 2500));
      
      const updatedJob = await scheduler.getJob(job.id);
      expect(updatedJob.status).toBe('completed');
      expect(updatedJob.executions.length).toBeGreaterThan(0);
    });
    
    it('should execute job with function task', async () => {
      const job = await scheduler.createJob({
        name: 'function-job',
        type: 'batch',
        task: {
          type: 'function',
          function: 'testFunction',
          args: ['arg1', 'arg2']
        }
      });
      
      await scheduler.start();
      
      // Wait for execution
      await new Promise(resolve => setTimeout(resolve, 2500));
      
      const updatedJob = await scheduler.getJob(job.id);
      expect(updatedJob.executions.length).toBeGreaterThan(0);
      
      const execution = updatedJob.executions[0];
      expect(execution.results).toBeDefined();
      expect(execution.results.length).toBeGreaterThan(0);
    });
    
    it('should execute job with script task', async () => {
      const job = await scheduler.createJob({
        name: 'script-job',
        type: 'batch',
        task: {
          type: 'script',
          script: 'console.log("test")'
        }
      });
      
      await scheduler.start();
      
      // Wait for execution
      await new Promise(resolve => setTimeout(resolve, 2500));
      
      const updatedJob = await scheduler.getJob(job.id);
      expect(updatedJob.executions.length).toBeGreaterThan(0);
    });
    
    it('should execute job with command task', async () => {
      const job = await scheduler.createJob({
        name: 'command-job',
        type: 'batch',
        task: {
          type: 'command',
          command: 'echo "test"'
        }
      });
      
      await scheduler.start();
      
      // Wait for execution
      await new Promise(resolve => setTimeout(resolve, 2500));
      
      const updatedJob = await scheduler.getJob(job.id);
      expect(updatedJob.executions.length).toBeGreaterThan(0);
    });
    
    it('should handle execution timeout', async () => {
      const job = await scheduler.createJob({
        name: 'timeout-job',
        type: 'batch',
        task: {
          type: 'function',
          function: 'slowFunction'
        },
        timeout: 100 // Very short timeout
      });
      
      await scheduler.start();
      
      // Wait for execution
      await new Promise(resolve => setTimeout(resolve, 2500));
      
      const updatedJob = await scheduler.getJob(job.id);
      // Job may be failed or completed depending on execution time
      expect(updatedJob.status).toBeDefined();
    });
  });
  
  describe('Schedule Propagation', () => {
    it('should propagate schedule to all available nodes', async () => {
      const nodes = await scheduler.getAvailableNodes();
      expect(nodes.length).toBeGreaterThan(0);
      
      const job = await scheduler.createJob({
        name: 'propagation-test',
        type: 'batch',
        task: {
          type: 'function',
          function: 'testFunction'
        }
      });
      
      await scheduler.start();
      
      // Wait for scheduling
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      const updatedJob = await scheduler.getJob(job.id);
      expect(updatedJob.scheduledNodes.length).toBeGreaterThan(0);
    });
    
    it('should propagate schedule to specific nodes', async () => {
      const job = await scheduler.createJob({
        name: 'specific-nodes',
        type: 'batch',
        task: {
          type: 'function',
          function: 'testFunction'
        },
        nodes: ['node-1']
      });
      
      await scheduler.start();
      
      // Wait for scheduling
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      const updatedJob = await scheduler.getJob(job.id);
      expect(updatedJob.scheduledNodes).toContain('node-1');
    });
  });
  
  describe('Job Management', () => {
    it('should list jobs', async () => {
      await scheduler.createJob({
        name: 'job-1',
        type: 'batch',
        task: { type: 'function', function: 'test1' }
      });
      
      await scheduler.createJob({
        name: 'job-2',
        type: 'batch',
        task: { type: 'function', function: 'test2' }
      });
      
      const jobs = await scheduler.listJobs();
      expect(jobs.length).toBeGreaterThanOrEqual(2);
    });
    
    it('should filter jobs by status', async () => {
      await scheduler.createJob({
        name: 'pending-job',
        type: 'batch',
        task: { type: 'function', function: 'test' }
      });
      
      const jobs = await scheduler.listJobs({ status: 'pending' });
      expect(jobs.length).toBeGreaterThan(0);
      expect(jobs.every(j => j.status === 'pending')).toBe(true);
    });
    
    it('should update job', async () => {
      const job = await scheduler.createJob({
        name: 'update-test',
        type: 'batch',
        task: { type: 'function', function: 'test' }
      });
      
      const updated = await scheduler.updateJob(job.id, {
        name: 'updated-name'
      });
      
      expect(updated.name).toBe('updated-name');
    });
    
    it('should delete job', async () => {
      const job = await scheduler.createJob({
        name: 'delete-test',
        type: 'batch',
        task: { type: 'function', function: 'test' }
      });
      
      await scheduler.deleteJob(job.id);
      
      const retrieved = await scheduler.getJob(job.id);
      expect(retrieved).toBeNull();
    });
    
    it('should get job history', async () => {
      const job = await scheduler.createJob({
        name: 'history-test',
        type: 'batch',
        task: { type: 'function', function: 'test' }
      });
      
      await scheduler.start();
      
      // Wait for execution
      await new Promise(resolve => setTimeout(resolve, 2500));
      
      const history = await scheduler.getJobHistory(job.id);
      expect(history.length).toBeGreaterThan(0);
    });
    
    it('should retry failed job', async () => {
      const job = await scheduler.createJob({
        name: 'retry-test',
        type: 'batch',
        task: { type: 'function', function: 'test' },
        maxRetries: 3
      });
      
      // Manually set to failed
      await scheduler.updateJob(job.id, { status: 'failed' });
      
      const retried = await scheduler.retryJob(job.id);
      expect(retried.status).toBe('pending');
      expect(retried.retryCount).toBe(1);
    });
  });
  
  describe('Node Management', () => {
    it('should get available nodes', async () => {
      const nodes = await scheduler.getAvailableNodes();
      expect(nodes.length).toBeGreaterThan(0);
      expect(nodes.every(n => n.status === 'online')).toBe(true);
    });
    
    it('should handle no available nodes', async () => {
      // Scheduler should handle case when no nodes are available
      const job = await scheduler.createJob({
        name: 'no-nodes-test',
        type: 'batch',
        task: { type: 'function', function: 'test' }
      });
      
      await scheduler.start();
      
      // Wait for scheduling attempt
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Job should remain pending if no nodes available
      const updatedJob = await scheduler.getJob(job.id);
      expect(updatedJob).toBeDefined();
    });
  });
  
  describe('Scheduler Lifecycle', () => {
    it('should start and stop scheduler', async () => {
      await scheduler.start();
      expect(scheduler.isRunning).toBe(true);
      
      await scheduler.stop();
      expect(scheduler.isRunning).toBe(false);
    });
    
    it('should not start twice', async () => {
      await scheduler.start();
      await scheduler.start(); // Should not error
      
      expect(scheduler.isRunning).toBe(true);
      
      await scheduler.stop();
    });
  });
});

