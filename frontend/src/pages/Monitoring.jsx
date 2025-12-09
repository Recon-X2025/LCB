import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function Monitoring() {
  const [selectedView, setSelectedView] = useState('system');
  const [refreshInterval, setRefreshInterval] = useState(5000);

  // Fetch all monitoring data
  const { data: monitoringData, isLoading } = useQuery({
    queryKey: ['monitoring', selectedView],
    queryFn: async () => {
      if (selectedView === 'all') {
        return await apiClient.get('/monitoring/all');
      } else if (selectedView === 'system') {
        return await apiClient.get('/monitoring/system');
      } else if (selectedView === 'services') {
        return await apiClient.get('/monitoring/services');
      } else if (selectedView === 'cluster') {
        return await apiClient.get('/monitoring/cluster');
      }
    },
    refetchInterval: refreshInterval
  });

  if (isLoading && !monitoringData) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading monitoring data...</div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Monitoring & Metrics</h1>
        <div className="flex items-center space-x-4">
          <label htmlFor="refresh-interval" className="text-sm text-gray-600">Refresh:</label>
          <select
            id="refresh-interval"
            name="refresh-interval"
            value={refreshInterval}
            onChange={(e) => setRefreshInterval(Number(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm"
          >
            <option value={1000}>1 second</option>
            <option value={2000}>2 seconds</option>
            <option value={5000}>5 seconds</option>
            <option value={10000}>10 seconds</option>
          </select>
        </div>
      </div>

      {/* View Selector */}
      <div className="flex space-x-2 border-b border-gray-200">
        <button
          onClick={() => setSelectedView('system')}
          className={`px-4 py-2 font-medium text-sm ${
            selectedView === 'system'
              ? 'border-b-2 border-blue-500 text-blue-600'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          System
        </button>
        <button
          onClick={() => setSelectedView('services')}
          className={`px-4 py-2 font-medium text-sm ${
            selectedView === 'services'
              ? 'border-b-2 border-blue-500 text-blue-600'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Services
        </button>
        <button
          onClick={() => setSelectedView('cluster')}
          className={`px-4 py-2 font-medium text-sm ${
            selectedView === 'cluster'
              ? 'border-b-2 border-blue-500 text-blue-600'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Cluster
        </button>
        <button
          onClick={() => setSelectedView('all')}
          className={`px-4 py-2 font-medium text-sm ${
            selectedView === 'all'
              ? 'border-b-2 border-blue-500 text-blue-600'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          All
        </button>
      </div>

      {/* Content */}
      {selectedView === 'system' && <SystemMetrics data={monitoringData} />}
      {selectedView === 'services' && <ServiceMetrics data={monitoringData} />}
      {selectedView === 'cluster' && <ClusterMetrics data={monitoringData} />}
      {selectedView === 'all' && <AllMetrics data={monitoringData} />}
    </div>
  );
}

// System Metrics Component
function SystemMetrics({ data }) {
  if (!data) return null;

  const summary = data.summary || {};
  const cpu = summary.cpu || {};
  const memory = summary.memory || {};
  const disk = summary.disk || {};
  const uptime = summary.uptime || {};

  return (
    <div className="space-y-6">
      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="CPU Usage"
          value={`${cpu.usage?.toFixed(1) || 0}%`}
          subtitle={`${cpu.cores || 0} cores`}
          color="blue"
        />
        <MetricCard
          title="Memory Usage"
          value={`${memory.usage?.toFixed(1) || 0}%`}
          subtitle={`${formatBytes(memory.used || 0)} / ${formatBytes(memory.total || 0)}`}
          color="green"
        />
        <MetricCard
          title="Disk Usage"
          value={`${disk.usage?.toFixed(1) || 0}%`}
          subtitle={`${formatBytes(disk.used || 0)} / ${formatBytes(disk.total || 0)}`}
          color="purple"
        />
        <MetricCard
          title="Uptime"
          value={formatUptime(uptime.process || 0)}
          subtitle="Process uptime"
          color="orange"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="CPU Usage" data={data.metrics?.['system.cpu.usage']} unit="%" />
        <ChartCard title="Memory Usage" data={data.metrics?.['system.memory.usage']} unit="%" />
        <ChartCard title="Disk Usage" data={data.metrics?.['system.disk.usage']} unit="%" />
        <ChartCard title="Load Average" data={data.metrics?.['system.load.1m']} unit="load" />
      </div>
    </div>
  );
}

// Service Metrics Component
function ServiceMetrics({ data }) {
  if (!data) return null;

  const services = data.services || {};
  const summary = data.summary || {};

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MetricCard
          title="Total Services"
          value={summary.totalServices || 0}
          color="blue"
        />
        <MetricCard
          title="Total Requests"
          value={summary.totalRequests || 0}
          color="green"
        />
        <MetricCard
          title="Total Errors"
          value={summary.totalErrors || 0}
          color="red"
        />
      </div>

      {/* Service List */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">Service Statistics</h2>
        <div className="space-y-4">
          {Object.entries(services).map(([serviceId, stats]) => (
            <ServiceCard key={serviceId} serviceId={serviceId} stats={stats} />
          ))}
        </div>
      </div>

      {/* KV Ops/sec Chart */}
      <ChartCard
        title="KV Operations per Second"
        data={data.metrics?.['service.kv-store.ops_per_sec']}
        unit="ops/s"
      />

      {/* Queue Depth Chart */}
      <ChartCard
        title="Total Queue Depth"
        data={data.metrics?.['service.queue.total_depth']}
        unit="messages"
      />
    </div>
  );
}

// Cluster Metrics Component
function ClusterMetrics({ data }) {
  if (!data) return null;

  const summary = data.summary || {};
  const nodes = data.nodes || {};

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total Nodes"
          value={summary.totalNodes || 0}
          color="blue"
        />
        <MetricCard
          title="Healthy Nodes"
          value={summary.healthyNodes || 0}
          color="green"
        />
        <MetricCard
          title="Cluster Health"
          value={`${summary.healthPercent?.toFixed(1) || 0}%`}
          color={summary.healthPercent >= 80 ? 'green' : 'yellow'}
        />
        <MetricCard
          title="Replication Factor"
          value={summary.replicationFactor || 0}
          color="purple"
        />
      </div>

      {/* Node List */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold mb-4">Cluster Nodes</h2>
        <div className="space-y-4">
          {Object.entries(nodes).map(([nodeId, nodeData]) => (
            <NodeCard key={nodeId} nodeId={nodeId} nodeData={nodeData} />
          ))}
        </div>
      </div>
    </div>
  );
}

// All Metrics Component
function AllMetrics({ data }) {
  if (!data) return null;

  return (
    <div className="space-y-6">
      <SystemMetrics data={data.system} />
      <ServiceMetrics data={data.services} />
      <ClusterMetrics data={data.cluster} />
    </div>
  );
}

// Metric Card Component
function MetricCard({ title, value, subtitle, color = 'blue' }) {
  const colorClasses = {
    blue: 'bg-blue-50 border-blue-200',
    green: 'bg-green-50 border-green-200',
    purple: 'bg-purple-50 border-purple-200',
    orange: 'bg-orange-50 border-orange-200',
    red: 'bg-red-50 border-red-200',
    yellow: 'bg-yellow-50 border-yellow-200'
  };

  return (
    <div className={`rounded-lg border p-4 ${colorClasses[color]}`}>
      <div className="text-sm font-medium text-gray-600">{title}</div>
      <div className="text-2xl font-bold text-gray-900 mt-1">{value}</div>
      {subtitle && <div className="text-xs text-gray-500 mt-1">{subtitle}</div>}
    </div>
  );
}

// Chart Card Component
function ChartCard({ title, data, unit = '' }) {
  const history = data?.history || [];
  const currentValue = data?.value || 0;

  // Get last 50 data points for chart
  const chartData = history.slice(-50);

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">{title}</h3>
        <div className="text-2xl font-bold text-gray-900">
          {currentValue.toFixed(2)} {unit}
        </div>
      </div>
      <SimpleLineChart data={chartData} unit={unit} />
    </div>
  );
}

// Simple Line Chart Component (SVG-based)
function SimpleLineChart({ data, unit }) {
  if (!data || data.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-gray-400">
        No data available
      </div>
    );
  }

  const width = 600;
  const height = 200;
  const padding = 20;

  const values = data.map(d => d.value || 0);
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);

  const xScale = (index) => padding + (index / (data.length - 1 || 1)) * (width - padding * 2);
  const yScale = (value) => height - padding - ((value - min) / (max - min || 1)) * (height - padding * 2);

  const points = data.map((d, i) => `${xScale(i)},${yScale(d.value || 0)}`).join(' ');

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48">
        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padding + ratio * (height - padding * 2);
          return (
            <line
              key={ratio}
              x1={padding}
              y1={y}
              x2={width - padding}
              y2={y}
              stroke="#e5e7eb"
              strokeWidth="1"
            />
          );
        })}

        {/* Chart line */}
        <polyline
          points={points}
          fill="none"
          stroke="#3b82f6"
          strokeWidth="2"
        />

        {/* Data points */}
        {data.map((d, i) => (
          <circle
            key={i}
            cx={xScale(i)}
            cy={yScale(d.value || 0)}
            r="3"
            fill="#3b82f6"
          />
        ))}
      </svg>
    </div>
  );
}

// Service Card Component
function ServiceCard({ serviceId, stats }) {
  const errorRate = stats.totalRequests > 0
    ? ((stats.failedRequests / stats.totalRequests) * 100).toFixed(2)
    : 0;

  return (
    <div className="border border-gray-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-semibold text-gray-900">{serviceId}</h3>
        <span className="text-sm text-gray-500">
          {stats.totalRequests} requests
        </span>
      </div>
      <div className="grid grid-cols-3 gap-4 text-sm">
        <div>
          <div className="text-gray-500">Success Rate</div>
          <div className="font-medium">
            {((stats.successfulRequests / stats.totalRequests || 0) * 100).toFixed(1)}%
          </div>
        </div>
        <div>
          <div className="text-gray-500">Avg Latency</div>
          <div className="font-medium">{stats.avgLatency?.toFixed(2) || 0}ms</div>
        </div>
        <div>
          <div className="text-gray-500">Error Rate</div>
          <div className={`font-medium ${errorRate > 5 ? 'text-red-600' : 'text-gray-900'}`}>
            {errorRate}%
          </div>
        </div>
      </div>
    </div>
  );
}

// Node Card Component
function NodeCard({ nodeId, nodeData }) {
  const status = nodeData.status === 1 ? 'Healthy' : 'Unhealthy';
  const statusColor = nodeData.status === 1 ? 'text-green-600' : 'text-red-600';

  return (
    <div className="border border-gray-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-semibold text-gray-900">{nodeId}</h3>
        <span className={`text-sm font-medium ${statusColor}`}>{status}</span>
      </div>
      <div className="grid grid-cols-3 gap-4 text-sm">
        <div>
          <div className="text-gray-500">CPU</div>
          <div className="font-medium">{nodeData.cpu?.toFixed(1) || 0}%</div>
        </div>
        <div>
          <div className="text-gray-500">Memory</div>
          <div className="font-medium">{nodeData.memory?.toFixed(1) || 0}%</div>
        </div>
        <div>
          <div className="text-gray-500">Uptime</div>
          <div className="font-medium">{formatUptime(nodeData.uptime || 0)}</div>
        </div>
      </div>
    </div>
  );
}

// Utility Functions
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

