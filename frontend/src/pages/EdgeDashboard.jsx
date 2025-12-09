/**
 * Edge Dashboard - Observability view for edge nodes
 */

import React, { useState, useEffect } from 'react';
import './EdgeDashboard.css';

export default function EdgeDashboard() {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  useEffect(() => {
    fetchMetrics();
    
    if (autoRefresh) {
      const interval = setInterval(fetchMetrics, 5000); // Refresh every 5 seconds
      return () => clearInterval(interval);
    }
  }, [autoRefresh]);

  const fetchMetrics = async () => {
    try {
      const response = await fetch('/api/edge/metrics');
      const data = await response.json();
      
      if (data.success) {
        setMetrics(data.metrics);
        setError(null);
      } else {
        setError(data.error || 'Failed to fetch metrics');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading && !metrics) {
    return (
      <div className="edge-dashboard">
        <div className="dashboard-header">
          <h1>Edge Dashboard</h1>
        </div>
        <div className="loading">Loading metrics...</div>
      </div>
    );
  }

  if (error && !metrics) {
    return (
      <div className="edge-dashboard">
        <div className="dashboard-header">
          <h1>Edge Dashboard</h1>
        </div>
        <div className="error">Error: {error}</div>
      </div>
    );
  }

  return (
    <div className="edge-dashboard">
      <div className="dashboard-header">
        <h1>Edge Dashboard</h1>
        <div className="header-controls">
          <label>
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            Auto-refresh
          </label>
          <button onClick={fetchMetrics}>Refresh</button>
        </div>
      </div>

      {metrics && (
        <div className="dashboard-content">
          {/* System Health Overview */}
          <div className="metrics-section">
            <h2>System Health</h2>
            <div className="health-cards">
              <HealthCard
                title="CPU Usage"
                value={`${metrics.system.cpu.usage.toFixed(1)}%`}
                status={getStatus(metrics.system.cpu.usage, 80, 60)}
                details={`${metrics.system.cpu.cores} cores`}
              />
              <HealthCard
                title="Memory Usage"
                value={`${metrics.system.memory.usagePercent.toFixed(1)}%`}
                status={getStatus(metrics.system.memory.usagePercent, 90, 75)}
                details={`${formatBytes(metrics.system.memory.used)} / ${formatBytes(metrics.system.memory.total)}`}
              />
              <HealthCard
                title="Disk Usage"
                value={`${metrics.storage.disk.usagePercent.toFixed(1)}%`}
                status={getStatus(metrics.storage.disk.usagePercent, 90, 75)}
                details={`${formatBytes(metrics.storage.disk.used)} / ${formatBytes(metrics.storage.disk.total)}`}
              />
            </div>
          </div>

          {/* Network Status */}
          <div className="metrics-section">
            <h2>Network Status</h2>
            {metrics.network.connected ? (
              <div className="network-status">
                <div className="status-indicator connected">
                  <span className="status-dot"></span>
                  Connected ({metrics.network.nodes.length} nodes)
                </div>
                <div className="link-quality-grid">
                  {Object.entries(metrics.network.linkQuality).map(([nodeId, link]) => (
                    <LinkQualityCard
                      key={nodeId}
                      nodeId={nodeId}
                      quality={link.quality}
                      latency={link.latency}
                      bandwidth={link.bandwidth}
                      packetLoss={link.packetLoss}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="network-status">
                <div className="status-indicator disconnected">
                  <span className="status-dot"></span>
                  Not Connected
                </div>
              </div>
            )}
          </div>

          {/* Telemetry Status */}
          <div className="metrics-section">
            <h2>Telemetry</h2>
            {metrics.telemetry.enabled ? (
              <div className="telemetry-status">
                <div className="telemetry-card">
                  <div className="telemetry-item">
                    <span className="label">Buffer Size:</span>
                    <span className="value">{metrics.telemetry.bufferSize}</span>
                  </div>
                  <div className="telemetry-item">
                    <span className="label">Pending Upload:</span>
                    <span className="value">{metrics.telemetry.pendingUpload}</span>
                  </div>
                  <div className="telemetry-item">
                    <span className="label">Uploaded:</span>
                    <span className="value">{metrics.telemetry.uploadedCount}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="telemetry-status">
                <div className="status-indicator disabled">
                  <span className="status-dot"></span>
                  Telemetry Disabled
                </div>
              </div>
            )}
          </div>

          {/* System Info */}
          <div className="metrics-section">
            <h2>System Information</h2>
            <div className="system-info">
              <div className="info-item">
                <span className="label">Uptime:</span>
                <span className="value">{formatUptime(metrics.system.uptime.process)}</span>
              </div>
              <div className="info-item">
                <span className="label">System Uptime:</span>
                <span className="value">{formatUptime(metrics.system.uptime.system)}</span>
              </div>
              <div className="info-item">
                <span className="label">Last Updated:</span>
                <span className="value">{new Date(metrics.timestamp).toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HealthCard({ title, value, status, details }) {
  return (
    <div className={`health-card ${status}`}>
      <div className="card-header">
        <h3>{title}</h3>
        <span className={`status-badge ${status}`}>{status}</span>
      </div>
      <div className="card-value">{value}</div>
      <div className="card-details">{details}</div>
    </div>
  );
}

function LinkQualityCard({ nodeId, quality, latency, bandwidth, packetLoss }) {
  const status = quality >= 80 ? 'good' : quality >= 60 ? 'fair' : 'poor';
  
  return (
    <div className={`link-quality-card ${status}`}>
      <div className="link-header">
        <h4>{nodeId}</h4>
        <span className={`quality-badge ${status}`}>{quality}%</span>
      </div>
      <div className="link-metrics">
        <div className="link-metric">
          <span className="metric-label">Latency:</span>
          <span className="metric-value">{latency}ms</span>
        </div>
        <div className="link-metric">
          <span className="metric-label">Bandwidth:</span>
          <span className="metric-value">{formatBandwidth(bandwidth)}</span>
        </div>
        <div className="link-metric">
          <span className="metric-label">Packet Loss:</span>
          <span className="metric-value">{packetLoss.toFixed(2)}%</span>
        </div>
      </div>
    </div>
  );
}

function getStatus(value, critical, warning) {
  if (value >= critical) return 'critical';
  if (value >= warning) return 'warning';
  return 'healthy';
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

function formatBandwidth(bps) {
  if (bps < 1000) return `${bps} bps`;
  if (bps < 1000000) return `${(bps / 1000).toFixed(2)} Kbps`;
  if (bps < 1000000000) return `${(bps / 1000000).toFixed(2)} Mbps`;
  return `${(bps / 1000000000).toFixed(2)} Gbps`;
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

