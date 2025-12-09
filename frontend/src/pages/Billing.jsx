import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';

export default function Billing() {
  const [dateRange, setDateRange] = useState({
    startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0]
  });

  // Fetch billing summary
  const { data: summaryData, isLoading } = useQuery({
    queryKey: ['billing-summary', dateRange.startDate, dateRange.endDate],
    queryFn: () => apiClient.getBillingSummary(dateRange.startDate, dateRange.endDate),
    refetchInterval: 10000
  });

  // Fetch usage data
  const { data: usageData } = useQuery({
    queryKey: ['billing-usage', dateRange.startDate, dateRange.endDate],
    queryFn: () => apiClient.getBillingUsage(dateRange.startDate, dateRange.endDate),
    refetchInterval: 10000
  });

  const handleExport = () => {
    const url = `/api/billing/export?startDate=${dateRange.startDate}&endDate=${dateRange.endDate}`;
    window.open(url, '_blank');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading billing data...</div>
      </div>
    );
  }

  const summary = summaryData?.summary;
  const usage = usageData?.usage || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-800">Billing & Usage</h1>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-700">Start:</label>
            <input
              type="date"
              value={dateRange.startDate}
              onChange={(e) => setDateRange({ ...dateRange, startDate: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-700">End:</label>
            <input
              type="date"
              value={dateRange.endDate}
              onChange={(e) => setDateRange({ ...dateRange, endDate: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <button
            onClick={handleExport}
            className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition"
          >
            📥 Export CSV
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <SummaryCard
            title="Compute"
            value={formatMs(summary.summary.totalComputeMs)}
            subtitle={`${summary.current.compute.functionExecutions} executions`}
            color="blue"
          />
          <SummaryCard
            title="Storage"
            value={formatBytes(summary.summary.totalStorageBytes)}
            subtitle={`${summary.current.storage.kvOperations} operations`}
            color="green"
          />
          <SummaryCard
            title="Queue"
            value={summary.summary.totalQueueOps}
            subtitle={`${summary.current.queue.totalMessages} messages`}
            color="purple"
          />
          <SummaryCard
            title="Containers"
            value={formatHours(summary.summary.totalContainerHours)}
            subtitle={`${summary.current.containers.containerStarts} starts`}
            color="orange"
          />
        </div>
      )}

      {/* Usage Graphs */}
      {summary && summary.aggregates && summary.aggregates.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <UsageChart
            title="Compute Usage Over Time"
            data={summary.aggregates}
            dataKey="aggregates.compute.ms"
            color="blue"
            formatValue={formatMs}
          />
          <UsageChart
            title="Storage Usage Over Time"
            data={summary.aggregates}
            dataKey="aggregates.storage.bytes"
            color="green"
            formatValue={formatBytes}
          />
          <UsageChart
            title="Queue Operations Over Time"
            data={summary.aggregates}
            dataKey="aggregates.queue.operations"
            color="purple"
            formatValue={(v) => v}
          />
          <UsageChart
            title="Container Hours Over Time"
            data={summary.aggregates}
            dataKey="aggregates.containers.hours"
            color="orange"
            formatValue={formatHours}
          />
        </div>
      )}

      {/* Detailed Usage Table */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-800">Usage Details</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Resource
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Amount
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Unit
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Timestamp
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {usage.slice(0, 100).map((event, index) => (
                <tr key={index}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {event.type}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {event.resource || event.operation || event.eventType || 'N/A'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {formatValue(event.amount, event.unit)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {event.unit}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {new Date(event.timestamp).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {usage.length === 0 && (
            <div className="p-6 text-center text-gray-500">
              No usage data available for the selected date range.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Summary Card Component
function SummaryCard({ title, value, subtitle, color }) {
  const colorClasses = {
    blue: 'bg-blue-50 border-blue-200 text-blue-800',
    green: 'bg-green-50 border-green-200 text-green-800',
    purple: 'bg-purple-50 border-purple-200 text-purple-800',
    orange: 'bg-orange-50 border-orange-200 text-orange-800'
  };

  return (
    <div className={`bg-white rounded-lg shadow p-6 border-l-4 ${colorClasses[color]}`}>
      <div className="text-sm font-medium text-gray-600 mb-1">{title}</div>
      <div className="text-2xl font-bold mb-1">{value}</div>
      <div className="text-xs text-gray-500">{subtitle}</div>
    </div>
  );
}

// Usage Chart Component
function UsageChart({ title, data, dataKey, color, formatValue }) {
  if (!data || data.length === 0) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">{title}</h3>
        <div className="text-gray-500 text-center py-8">No data available</div>
      </div>
    );
  }

  const maxValue = Math.max(...data.map(d => {
    const keys = dataKey.split('.');
    let value = d;
    for (const key of keys) {
      value = value?.[key];
    }
    return value || 0;
  }));

  const colorClasses = {
    blue: 'bg-blue-500',
    green: 'bg-green-500',
    purple: 'bg-purple-500',
    orange: 'bg-orange-500'
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-gray-800 mb-4">{title}</h3>
      <div className="space-y-2">
        {data.slice(-20).map((item, index) => {
          const keys = dataKey.split('.');
          let value = item;
          for (const key of keys) {
            value = value?.[key];
          }
          const percentage = maxValue > 0 ? (value / maxValue) * 100 : 0;
          
          return (
            <div key={index} className="flex items-center gap-3">
              <div className="text-xs text-gray-600 w-24 truncate">
                {new Date(item.timestamp).toLocaleTimeString()}
              </div>
              <div className="flex-1 bg-gray-200 rounded-full h-6 relative">
                <div
                  className={`${colorClasses[color]} h-6 rounded-full flex items-center justify-end pr-2`}
                  style={{ width: `${percentage}%` }}
                >
                  {percentage > 10 && (
                    <span className="text-xs text-white font-medium">
                      {formatValue(value)}
                    </span>
                  )}
                </div>
              </div>
              {percentage <= 10 && (
                <div className="text-xs text-gray-600 w-20 text-right">
                  {formatValue(value)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Formatting helpers
function formatMs(ms) {
  if (ms < 1000) return `${ms.toFixed(0)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`;
  return `${(ms / 60000).toFixed(2)}min`;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)}KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)}GB`;
}

function formatHours(hours) {
  if (hours < 1) return `${(hours * 60).toFixed(2)}min`;
  return `${hours.toFixed(2)}h`;
}

function formatValue(value, unit) {
  if (unit === 'ms') return formatMs(value);
  if (unit === 'bytes') return formatBytes(value);
  if (unit === 'hours') return formatHours(value);
  return value;
}

