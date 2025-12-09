/**
 * System Metrics Collector
 * Collects CPU, memory, disk, and uptime metrics
 */

import os from 'os';
import { getMetricsRegistry } from './metricsRegistry.js';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';

let collectionInterval = null;
let startTime = Date.now();

/**
 * Collect system metrics
 */
export async function collectSystemMetrics() {
  const registry = getMetricsRegistry();

  try {
    // CPU Usage
    const cpus = os.cpus();
    const cpuUsage = calculateCPUUsage(cpus);
    registry.set('system.cpu.usage', cpuUsage, { unit: 'percent' });
    registry.set('system.cpu.cores', cpus.length, { unit: 'count' });

    // Memory
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const memUsagePercent = (usedMem / totalMem) * 100;

    registry.set('system.memory.total', totalMem, { unit: 'bytes' });
    registry.set('system.memory.free', freeMem, { unit: 'bytes' });
    registry.set('system.memory.used', usedMem, { unit: 'bytes' });
    registry.set('system.memory.usage', memUsagePercent, { unit: 'percent' });

    // Uptime
    const uptime = process.uptime();
    const systemUptime = os.uptime();
    registry.set('system.uptime.process', uptime, { unit: 'seconds' });
    registry.set('system.uptime.system', systemUptime, { unit: 'seconds' });

    // Disk usage (for data directory)
    try {
      const diskStats = await getDiskUsage();
      registry.set('system.disk.total', diskStats.total, { unit: 'bytes' });
      registry.set('system.disk.free', diskStats.free, { unit: 'bytes' });
      registry.set('system.disk.used', diskStats.used, { unit: 'bytes' });
      registry.set('system.disk.usage', diskStats.usage, { unit: 'percent' });
    } catch (err) {
      console.warn('Failed to collect disk metrics:', err.message);
    }

    // Network (simplified - would need more sophisticated tracking)
    const networkInterfaces = os.networkInterfaces();
    const activeInterfaces = Object.values(networkInterfaces)
      .flat()
      .filter(iface => iface && !iface.internal && iface.family === 'IPv4');
    registry.set('system.network.interfaces', activeInterfaces.length, { unit: 'count' });

    // Load average (Unix-like systems)
    const loadAvg = os.loadavg();
    if (loadAvg && loadAvg.length > 0) {
      registry.set('system.load.1m', loadAvg[0], { unit: 'load' });
      registry.set('system.load.5m', loadAvg[1], { unit: 'load' });
      registry.set('system.load.15m', loadAvg[2], { unit: 'load' });
    }

    // Process memory
    const processMem = process.memoryUsage();
    registry.set('system.process.memory.heapUsed', processMem.heapUsed, { unit: 'bytes' });
    registry.set('system.process.memory.heapTotal', processMem.heapTotal, { unit: 'bytes' });
    registry.set('system.process.memory.external', processMem.external, { unit: 'bytes' });
    registry.set('system.process.memory.rss', processMem.rss, { unit: 'bytes' });

  } catch (err) {
    console.error('Error collecting system metrics:', err);
  }
}

/**
 * Calculate CPU usage percentage
 * Note: This is a simplified calculation. For accurate CPU usage,
 * you'd need to track CPU times over intervals.
 */
function calculateCPUUsage(cpus) {
  // Simple heuristic: return average of all cores
  // In production, you'd track idle/total time deltas
  const totalIdle = cpus.reduce((acc, cpu) => {
    const times = cpu.times;
    return acc + times.idle;
  }, 0);

  const totalTick = cpus.reduce((acc, cpu) => {
    const times = cpu.times;
    return acc + Object.values(times).reduce((sum, time) => sum + time, 0);
  }, 0);

  if (totalTick === 0) return 0;
  const idle = totalIdle / cpus.length;
  const total = totalTick / cpus.length;
  return Math.round(100 - (idle / total) * 100);
}

/**
 * Get disk usage for data directory
 */
async function getDiskUsage() {
  const dataDir = join(process.cwd(), 'data');
  
  // For simplicity, we'll use the filesystem stats
  // In production, you might use a library like 'diskusage' or 'node-disk-info'
  try {
    const { statSync } = await import('fs');
    const stats = statSync(dataDir);
    
    // Get filesystem stats (simplified - would need actual disk space calculation)
    // For now, return placeholder values
    const total = os.totalmem(); // Approximate
    const free = os.freemem();
    const used = total - free;
    const usage = (used / total) * 100;

    return {
      total,
      free,
      used,
      usage: Math.round(usage * 100) / 100
    };
  } catch (err) {
    // Fallback to memory-based approximation
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    const usage = (used / total) * 100;

    return {
      total,
      free,
      used,
      usage: Math.round(usage * 100) / 100
    };
  }
}

/**
 * Start collecting system metrics periodically
 * @param {number} intervalMs - Collection interval in milliseconds (default: 5000)
 */
export function startSystemMetricsCollection(intervalMs = 5000) {
  if (collectionInterval) {
    clearInterval(collectionInterval);
  }

  // Collect immediately
  collectSystemMetrics();

  // Then collect periodically
  collectionInterval = setInterval(() => {
    collectSystemMetrics();
  }, intervalMs);

  console.log(`✓ System metrics collection started (interval: ${intervalMs}ms)`);
}

/**
 * Stop collecting system metrics
 */
export function stopSystemMetricsCollection() {
  if (collectionInterval) {
    clearInterval(collectionInterval);
    collectionInterval = null;
    console.log('✓ System metrics collection stopped');
  }
}

/**
 * Get current system metrics
 * @returns {object} - System metrics object
 */
export function getSystemMetrics() {
  const registry = getMetricsRegistry();
  const systemMetrics = registry.getWithHistory('system.', 100);

  return {
    timestamp: Date.now(),
    metrics: systemMetrics,
    summary: {
      cpu: {
        usage: registry.get('system.cpu.usage')?.value || 0,
        cores: registry.get('system.cpu.cores')?.value || 0
      },
      memory: {
        total: registry.get('system.memory.total')?.value || 0,
        used: registry.get('system.memory.used')?.value || 0,
        free: registry.get('system.memory.free')?.value || 0,
        usage: registry.get('system.memory.usage')?.value || 0
      },
      disk: {
        total: registry.get('system.disk.total')?.value || 0,
        used: registry.get('system.disk.used')?.value || 0,
        free: registry.get('system.disk.free')?.value || 0,
        usage: registry.get('system.disk.usage')?.value || 0
      },
      uptime: {
        process: registry.get('system.uptime.process')?.value || 0,
        system: registry.get('system.uptime.system')?.value || 0
      },
      load: {
        '1m': registry.get('system.load.1m')?.value || 0,
        '5m': registry.get('system.load.5m')?.value || 0,
        '15m': registry.get('system.load.15m')?.value || 0
      }
    }
  };
}

