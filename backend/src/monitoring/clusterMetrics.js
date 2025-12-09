/**
 * Cluster Metrics Collector
 * Tracks node health, replication stats, and cluster status
 */

import { getMetricsRegistry } from './metricsRegistry.js';

/**
 * Record cluster node health
 * @param {string} nodeId - Node identifier
 * @param {object} health - Health status object
 */
export function recordNodeHealth(nodeId, health) {
  const registry = getMetricsRegistry();
  
  registry.set(`cluster.node.${nodeId}.status`, health.status === 'healthy' ? 1 : 0, { unit: 'boolean' });
  registry.set(`cluster.node.${nodeId}.uptime`, health.uptime || 0, { unit: 'seconds' });
  registry.set(`cluster.node.${nodeId}.lastSeen`, health.lastSeen || Date.now(), { unit: 'timestamp' });
  
  if (health.cpu !== undefined) {
    registry.set(`cluster.node.${nodeId}.cpu`, health.cpu, { unit: 'percent' });
  }
  
  if (health.memory !== undefined) {
    registry.set(`cluster.node.${nodeId}.memory`, health.memory, { unit: 'percent' });
  }
}

/**
 * Record replication operation
 * @param {string} operation - Operation type (replicate, sync, conflict)
 * @param {string} nodeId - Target node ID
 * @param {number} latency - Replication latency in milliseconds
 * @param {boolean} success - Whether replication was successful
 */
export function recordReplicationOperation(operation, nodeId, latency, success = true) {
  const registry = getMetricsRegistry();
  
  registry.increment(`cluster.replication.${operation}.total`, 1);
  registry.increment(`cluster.replication.${operation}.${success ? 'success' : 'failed'}`, 1);
  
  if (nodeId) {
    registry.increment(`cluster.replication.node.${nodeId}.${operation}`, 1);
    registry.set(`cluster.replication.node.${nodeId}.latency.${operation}`, latency, { unit: 'ms' });
  }
  
  registry.set(`cluster.replication.latency.${operation}`, latency, { unit: 'ms' });
}

/**
 * Record cluster membership change
 * @param {string} event - Event type (join, leave, fail)
 * @param {string} nodeId - Node identifier
 */
export function recordClusterEvent(event, nodeId) {
  const registry = getMetricsRegistry();
  registry.increment(`cluster.events.${event}`, 1);
  registry.set(`cluster.events.last.${event}`, Date.now(), { unit: 'timestamp' });
  
  if (nodeId) {
    registry.set(`cluster.node.${nodeId}.lastEvent`, event, {});
    registry.set(`cluster.node.${nodeId}.lastEventTime`, Date.now(), { unit: 'timestamp' });
  }
}

/**
 * Update cluster statistics
 * @param {object} clusterInfo - Cluster information from ClusterManager
 */
export function updateClusterStats(clusterInfo) {
  const registry = getMetricsRegistry();
  
  if (!clusterInfo) return;
  
  // Node count
  const nodeCount = clusterInfo.nodes?.length || 0;
  registry.set('cluster.nodes.total', nodeCount, { unit: 'count' });
  
  // Leader status
  const isLeader = clusterInfo.leaderId === clusterInfo.nodeId;
  registry.set('cluster.leader.isCurrent', isLeader ? 1 : 0, { unit: 'boolean' });
  registry.set('cluster.leader.id', clusterInfo.leaderId || 'none', {});
  
  // Replication factor
  const replicationFactor = clusterInfo.replicationFactor || 0;
  registry.set('cluster.replication.factor', replicationFactor, { unit: 'count' });
  
  // Cluster health (percentage of healthy nodes)
  if (clusterInfo.nodes && clusterInfo.nodes.length > 0) {
    const healthyNodes = clusterInfo.nodes.filter(n => n.status === 'healthy' || n.isAlive).length;
    const healthPercent = (healthyNodes / nodeCount) * 100;
    registry.set('cluster.health.percent', healthPercent, { unit: 'percent' });
    registry.set('cluster.health.healthyNodes', healthyNodes, { unit: 'count' });
  }
  
  // Network latency (if available)
  if (clusterInfo.networkLatency) {
    registry.set('cluster.network.latency.avg', clusterInfo.networkLatency.avg || 0, { unit: 'ms' });
    registry.set('cluster.network.latency.min', clusterInfo.networkLatency.min || 0, { unit: 'ms' });
    registry.set('cluster.network.latency.max', clusterInfo.networkLatency.max || 0, { unit: 'ms' });
  }
}

/**
 * Get cluster metrics
 * @returns {object} - Cluster metrics object
 */
export function getClusterMetrics() {
  const registry = getMetricsRegistry();
  const clusterMetrics = registry.getWithHistory('cluster.', 100);
  
  // Extract node information
  const nodes = {};
  const nodeMetrics = registry.getAll('cluster.node.');
  
  for (const metric of nodeMetrics) {
    const parts = metric.name.split('.');
    if (parts.length >= 3) {
      const nodeId = parts[2];
      if (!nodes[nodeId]) {
        nodes[nodeId] = {};
      }
      
      const metricName = parts.slice(3).join('.');
      nodes[nodeId][metricName] = metric.value;
      nodes[nodeId][`${metricName}_timestamp`] = metric.timestamp;
    }
  }
  
  return {
    timestamp: Date.now(),
    metrics: clusterMetrics,
    nodes,
    summary: {
      totalNodes: registry.get('cluster.nodes.total')?.value || 0,
      isLeader: registry.get('cluster.leader.isCurrent')?.value === 1,
      leaderId: registry.get('cluster.leader.id')?.value || 'none',
      replicationFactor: registry.get('cluster.replication.factor')?.value || 0,
      healthPercent: registry.get('cluster.health.percent')?.value || 0,
      healthyNodes: registry.get('cluster.health.healthyNodes')?.value || 0
    }
  };
}

/**
 * Initialize cluster metrics collection
 * This should be called when cluster manager is available
 * @param {object} clusterManager - ClusterManager instance
 * @param {number} intervalMs - Update interval in milliseconds
 */
export function startClusterMetricsCollection(clusterManager, intervalMs = 10000) {
  if (!clusterManager) {
    console.warn('Cluster manager not available, skipping cluster metrics collection');
    return;
  }
  
  // Update immediately
  try {
    const clusterStatus = clusterManager.getStatus();
    updateClusterStats(clusterStatus);
  } catch (err) {
    console.warn('Failed to get initial cluster status:', err.message);
  }
  
  // Update periodically
  const interval = setInterval(() => {
    try {
      const clusterStatus = clusterManager.getStatus();
      updateClusterStats(clusterStatus);
    } catch (err) {
      console.warn('Failed to update cluster metrics:', err.message);
    }
  }, intervalMs);
  
  console.log(`✓ Cluster metrics collection started (interval: ${intervalMs}ms)`);
  
  return interval;
}

