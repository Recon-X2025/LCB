/**
 * Edge-specific API routes
 */

import os from 'os';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getOfflineTelemetryCollector } from '../telemetry/offlineCollector.js';
import { getEdgeMesh } from '../cluster/mesh.js';
import { getSystemMetrics } from '../monitoring/systemMetrics.js';

/**
 * Register edge routes
 */
export async function registerEdgeRoutes(fastify) {
  // Get edge metrics
  fastify.get('/api/edge/metrics', async (request, reply) => {
    try {
      const metrics = await getEdgeMetrics();
      return {
        success: true,
        metrics
      };
    } catch (err) {
      reply.code(500);
      return {
        success: false,
        error: err.message
      };
    }
  });

  // Get node health
  fastify.get('/api/edge/nodes/:nodeId/health', async (request, reply) => {
    try {
      const { nodeId } = request.params;
      const health = await getNodeHealth(nodeId);
      return {
        success: true,
        health
      };
    } catch (err) {
      reply.code(500);
      return {
        success: false,
        error: err.message
      };
    }
  });
}

/**
 * Get compact edge metrics
 */
async function getEdgeMetrics() {
  try {
    const storageManager = getStorageManager();
    await storageManager.initialize();
  } catch (err) {
    // Storage manager may already be initialized
  }

  // System metrics
  const systemMetrics = getSystemMetrics();

  // Network metrics (from mesh if available)
  const networkMetrics = await getNetworkMetrics();

  // Telemetry metrics
  const telemetryMetrics = await getTelemetryMetrics();

  // Storage metrics
  const storageMetrics = await getStorageMetrics();

  return {
    timestamp: new Date().toISOString(),
    system: systemMetrics,
    network: networkMetrics,
    telemetry: telemetryMetrics,
    storage: storageMetrics
  };
}

/**
 * Get system metrics
 */
function getSystemMetrics() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const memUsagePercent = (usedMem / totalMem) * 100;

  const cpus = os.cpus();
  const cpuUsage = calculateCPUUsage(cpus);

  return {
    cpu: {
      usage: cpuUsage,
      cores: cpus.length
    },
    memory: {
      total: totalMem,
      used: usedMem,
      free: freeMem,
      usagePercent: memUsagePercent
    },
    uptime: {
      process: process.uptime(),
      system: os.uptime()
    }
  };
}

/**
 * Calculate CPU usage
 */
function calculateCPUUsage(cpus) {
  if (!cpus || cpus.length === 0) return 0;

  let totalIdle = 0;
  let totalTick = 0;

  for (const cpu of cpus) {
    for (const type in cpu.times) {
      totalTick += cpu.times[type];
    }
    totalIdle += cpu.times.idle;
  }

  const idle = totalIdle / cpus.length;
  const total = totalTick / cpus.length;
  const usage = 100 - ~~(100 * idle / total);

  return Math.max(0, Math.min(100, usage));
}

/**
 * Get network metrics from mesh
 */
async function getNetworkMetrics() {
  try {
    const mesh = getEdgeMesh();
    if (!mesh || !mesh.initialized) {
      return {
        connected: false,
        nodes: [],
        linkQuality: {}
      };
    }

    const telemetry = mesh.getAllTelemetry();
    const routingTable = mesh.getRoutingTable();

    // Calculate link quality from telemetry
    const linkQuality = {};
    for (const stat of telemetry) {
      const avgLatency = stat.latency.length > 0
        ? stat.latency.reduce((a, b) => a + b, 0) / stat.latency.length
        : 0;
      const avgBandwidth = stat.bandwidth.length > 0
        ? stat.bandwidth.reduce((a, b) => a + b, 0) / stat.bandwidth.length
        : 0;
      const packetLoss = stat.packetLoss || 0;

      // Calculate quality score (0-100)
      const latencyScore = Math.max(0, 100 - (avgLatency / 10)); // Lower latency = higher score
      const bandwidthScore = Math.min(100, (avgBandwidth / 1000000) * 10); // Higher bandwidth = higher score
      const lossScore = Math.max(0, 100 - (packetLoss * 1000)); // Lower loss = higher score

      const quality = (latencyScore + bandwidthScore + lossScore) / 3;

      linkQuality[stat.peerId] = {
        quality: Math.round(quality),
        latency: Math.round(avgLatency),
        bandwidth: Math.round(avgBandwidth),
        packetLoss: Math.round(packetLoss * 100) / 100
      };
    }

    return {
      connected: true,
      nodes: telemetry.map(t => t.peerId),
      linkQuality,
      routingTable: routingTable.map(route => ({
        destination: route.destination,
        cost: route.cost,
        hops: route.path.length
      }))
    };
  } catch (err) {
    return {
      connected: false,
      nodes: [],
      linkQuality: {},
      error: err.message
    };
  }
}

/**
 * Get telemetry metrics
 */
async function getTelemetryMetrics() {
  try {
    const collector = getOfflineTelemetryCollector();
    if (!collector || !collector.initialized) {
      return {
        enabled: false,
        bufferSize: 0,
        pendingUpload: 0
      };
    }

    await collector.initialize();
    const stats = collector.getStats();

    return {
      enabled: true,
      bufferSize: stats.bufferSize,
      pendingUpload: stats.pendingUpload,
      uploadedCount: stats.uploadedCount,
      archivedCount: stats.archivedCount
    };
  } catch (err) {
    return {
      enabled: false,
      bufferSize: 0,
      pendingUpload: 0,
      error: err.message
    };
  }
}

/**
 * Get storage metrics
 */
async function getStorageMetrics() {
  try {
    const storageManager = getStorageManager();
    await storageManager.initialize();

    // Get disk usage for data directory
    const dataPath = './data';
    const diskStats = await getDiskUsage(dataPath);

    return {
      disk: {
        total: diskStats.total,
        used: diskStats.used,
        free: diskStats.free,
        usagePercent: diskStats.usage
      }
    };
  } catch (err) {
    return {
      disk: {
        total: 0,
        used: 0,
        free: 0,
        usagePercent: 0
      },
      error: err.message
    };
  }
}

/**
 * Get disk usage
 */
async function getDiskUsage(path) {
  try {
    // Try to use fs.statfs if available (Unix-like systems)
    try {
      const { statfs } = await import('fs');
      const { promisify } = await import('util');
      const statfsAsync = promisify(statfs);

      const stats = await statfsAsync(path);
      const total = stats.blocks * stats.bsize;
      const free = stats.bavail * stats.bsize;
      const used = total - free;
      const usage = (used / total) * 100;

      return {
        total,
        used,
        free,
        usage: Math.round(usage * 100) / 100
      };
    } catch (statfsErr) {
      // Fallback: use os.totalmem() as approximation
      const os = require('os');
      const total = os.totalmem() * 2; // Approximate disk size
      const free = os.freemem() * 2;
      const used = total - free;
      const usage = (used / total) * 100;

      return {
        total,
        used,
        free,
        usage: Math.round(usage * 100) / 100
      };
    }
  } catch (err) {
    // Final fallback
    const os = require('os');
    return {
      total: os.totalmem() * 2,
      used: os.totalmem(),
      free: os.totalmem(),
      usage: 50
    };
  }
}

/**
 * Get node health
 */
async function getNodeHealth(nodeId) {
  const metrics = await getEdgeMetrics();
  
  // Calculate health score
  const healthScore = calculateHealthScore(metrics);

  return {
    nodeId,
    health: {
      score: healthScore,
      status: getHealthStatus(healthScore),
      timestamp: new Date().toISOString()
    },
    metrics: {
      system: metrics.system,
      network: metrics.network,
      storage: metrics.storage
    }
  };
}

/**
 * Calculate health score (0-100)
 */
function calculateHealthScore(metrics) {
  let score = 100;

  // CPU usage penalty
  if (metrics.system.cpu.usage > 80) {
    score -= 20;
  } else if (metrics.system.cpu.usage > 60) {
    score -= 10;
  }

  // Memory usage penalty
  if (metrics.system.memory.usagePercent > 90) {
    score -= 20;
  } else if (metrics.system.memory.usagePercent > 75) {
    score -= 10;
  }

  // Disk usage penalty
  if (metrics.storage.disk.usagePercent > 90) {
    score -= 20;
  } else if (metrics.storage.disk.usagePercent > 75) {
    score -= 10;
  }

  // Network connectivity bonus/penalty
  if (metrics.network.connected && metrics.network.nodes.length > 0) {
    // Bonus for good connectivity
    const avgQuality = Object.values(metrics.network.linkQuality)
      .reduce((sum, link) => sum + link.quality, 0) / Object.keys(metrics.network.linkQuality).length;
    if (avgQuality > 80) {
      score += 5;
    }
  } else {
    // Penalty for no connectivity
    score -= 15;
  }

  return Math.max(0, Math.min(100, score));
}

/**
 * Get health status
 */
function getHealthStatus(score) {
  if (score >= 80) return 'healthy';
  if (score >= 60) return 'degraded';
  if (score >= 40) return 'unhealthy';
  return 'critical';
}

