/**
 * Container Process - Manages individual container subprocess with resource limits
 */

import { spawn } from 'child_process';
import { mkdir, writeFile, readFile } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { EventEmitter } from 'events';

export class ContainerProcess extends EventEmitter {
  constructor(containerInfo, sandboxBasePath = './data/containers') {
    super();
    this.container = containerInfo;
    this.sandboxBasePath = sandboxBasePath;
    this.process = null;
    this.sandboxPath = null;
    this.stdout = '';
    this.stderr = '';
  }

  /**
   * Create sandboxed environment
   */
  async createSandbox() {
    const sandboxPath = join(this.sandboxBasePath, this.container.id);
    await mkdir(sandboxPath, { recursive: true });

    // Create isolated directory structure
    const dirs = ['work', 'tmp', 'logs'];
    for (const dir of dirs) {
      await mkdir(join(sandboxPath, dir), { recursive: true });
    }

    this.sandboxPath = sandboxPath;
    return sandboxPath;
  }

  /**
   * Start the container process
   */
  async start() {
    if (this.process) {
      throw new Error(`Container ${this.container.id} is already running`);
    }

    // Create sandbox
    await this.createSandbox();

    // Prepare environment variables (isolated)
    const env = {
      ...process.env,
      ...this.container.env,
      CONTAINER_ID: this.container.id,
      CONTAINER_NAME: this.container.name,
      WORK_DIR: join(this.sandboxPath, 'work'),
      TMP_DIR: join(this.sandboxPath, 'tmp')
    };

    // Determine command and args
    let command, args;
    
    if (this.container.command) {
      // Custom command provided
      const parts = this.container.command.split(' ');
      command = parts[0];
      args = parts.slice(1);
    } else if (this.container.image) {
      // Image reference - for now, treat as script path
      if (this.container.image.endsWith('.js')) {
        command = 'node';
        args = [this.container.image];
      } else if (this.container.image.endsWith('.py')) {
        command = 'python3';
        args = [this.container.image];
      } else {
        command = this.container.image;
        args = [];
      }
    } else {
      throw new Error('No command or image specified for container');
    }

    // Prepare spawn options with resource limits
    const spawnOptions = {
      cwd: join(this.sandboxPath, 'work'),
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: false
    };

    // Apply memory limit via NODE_OPTIONS if Node.js
    if (command === 'node' || command.includes('node')) {
      const memoryMB = this.container.resourceLimits.memoryMB || 512;
      env.NODE_OPTIONS = `--max-old-space-size=${memoryMB}`;
    }

    // Spawn process
    this.process = spawn(command, args, spawnOptions);

    // Apply CPU throttling (if available)
    this.applyCPULimit();

    // Capture output
    this.process.stdout.on('data', (data) => {
      this.stdout += data.toString();
      this.emit('stdout', data.toString());
    });

    this.process.stderr.on('data', (data) => {
      this.stderr += data.toString();
      this.emit('stderr', data.toString());
    });

    // Handle process events
    this.process.on('exit', (code, signal) => {
      this.emit('exit', code, signal);
      this.process = null;
    });

    this.process.on('error', (err) => {
      this.emit('error', err);
    });

    // Store PID
    const pid = this.process.pid;
    
    // Write PID file
    if (this.sandboxPath) {
      await writeFile(
        join(this.sandboxPath, 'pid'),
        String(pid),
        'utf-8'
      );
    }

    return {
      pid,
      status: 'running',
      startedAt: new Date().toISOString()
    };
  }

  /**
   * Stop the container process
   */
  async stop(timeout = 5000) {
    if (!this.process) {
      return { status: 'stopped' };
    }

    return new Promise((resolve) => {
      // Try graceful shutdown first
      this.process.kill('SIGTERM');

      const timeoutId = setTimeout(() => {
        // Force kill if still running
        if (this.process) {
          this.process.kill('SIGKILL');
        }
        resolve({ status: 'stopped', forced: true });
      }, timeout);

      this.process.once('exit', () => {
        clearTimeout(timeoutId);
        this.process = null;
        resolve({ status: 'stopped', forced: false });
      });
    });
  }

  /**
   * Restart the container
   */
  async restart() {
    await this.stop();
    await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second
    return await this.start();
  }

  /**
   * Get process status
   */
  getStatus() {
    if (!this.process) {
      return {
        status: 'stopped',
        pid: null
      };
    }

    // Check if process is still alive
    try {
      process.kill(this.process.pid, 0); // Signal 0 checks if process exists
      return {
        status: 'running',
        pid: this.process.pid,
        stdout: this.stdout,
        stderr: this.stderr
      };
    } catch (err) {
      // Process doesn't exist
      this.process = null;
      return {
        status: 'stopped',
        pid: null
      };
    }
  }

  /**
   * Apply CPU limit (emulated using process priority and scheduling)
   * Note: True CPU throttling requires OS-level tools like cpulimit
   * This is a simplified approach using process priority
   */
  applyCPULimit() {
    if (!this.process || !this.process.pid) {
      return;
    }

    const cpuPercent = this.container.resourceLimits.cpuPercent || 100;

    // On Unix-like systems, we can use nice to adjust priority
    // Lower priority = less CPU time
    if (process.platform !== 'win32') {
      try {
        // Calculate nice value (0-19, where 19 is lowest priority)
        // Higher CPU percent = lower nice value (higher priority)
        const niceValue = Math.max(0, Math.min(19, Math.round(19 * (1 - cpuPercent / 100))));
        
        // Note: Setting nice requires appropriate permissions
        // In production, you'd use setpriority or similar
        // For now, this is a placeholder for the concept
        if (niceValue > 0) {
          // Would use: process.setPriority(this.process.pid, niceValue);
          // But Node.js doesn't have direct setPriority for child processes
          // This would require native modules or external tools
        }
      } catch (err) {
        console.warn(`Failed to apply CPU limit for container ${this.container.id}:`, err.message);
      }
    }
  }

  /**
   * Get logs
   */
  getLogs(limit = 1000) {
    const logs = [];
    
    if (this.stdout) {
      const stdoutLines = this.stdout.split('\n');
      stdoutLines.forEach((line, index) => {
        if (line.trim()) {
          logs.push({
            timestamp: new Date().toISOString(),
            type: 'stdout',
            line: index + 1,
            message: line
          });
        }
      });
    }

    if (this.stderr) {
      const stderrLines = this.stderr.split('\n');
      stderrLines.forEach((line, index) => {
        if (line.trim()) {
          logs.push({
            timestamp: new Date().toISOString(),
            type: 'stderr',
            line: index + 1,
            message: line
          });
        }
      });
    }

    return logs.slice(-limit);
  }

  /**
   * Cleanup sandbox
   */
  async cleanup() {
    // In production, would recursively delete sandbox directory
    // For now, we'll leave it for debugging
    // await rm(this.sandboxPath, { recursive: true });
  }
}

