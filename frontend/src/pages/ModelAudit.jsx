/**
 * Model Audit Page
 * View and search model invocation audit logs
 */

import React, { useState, useEffect } from 'react';
import './ModelAudit.css';

export default function ModelAudit() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [filters, setFilters] = useState({
    modelId: '',
    userId: '',
    startDate: '',
    endDate: '',
    success: ''
  });
  const [pagination, setPagination] = useState({
    limit: 100,
    offset: 0,
    total: 0
  });

  useEffect(() => {
    fetchLogs();
    fetchStats();
  }, [filters, pagination.offset]);

  const fetchLogs = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const params = new URLSearchParams({
        limit: pagination.limit.toString(),
        offset: pagination.offset.toString()
      });
      
      if (filters.modelId) params.append('modelId', filters.modelId);
      if (filters.userId) params.append('userId', filters.userId);
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);
      if (filters.success !== '') params.append('success', filters.success);
      
      const response = await fetch(`/api/inference/audit?${params}`, {
        credentials: 'include'
      });
      const data = await response.json();
      
      if (data.success) {
        setLogs(data.entries || []);
        setPagination(prev => ({
          ...prev,
          total: data.total || 0
        }));
      } else {
        setError(data.error || 'Failed to fetch audit logs');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const params = new URLSearchParams();
      if (filters.modelId) params.append('modelId', filters.modelId);
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);
      
      const response = await fetch(`/api/inference/audit/stats?${params}`, {
        credentials: 'include'
      });
      const data = await response.json();
      
      if (data.success) {
        setStats(data.statistics);
      }
    } catch (err) {
      // Ignore stats errors
    }
  };

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({
      ...prev,
      [key]: value
    }));
    setPagination(prev => ({
      ...prev,
      offset: 0
    }));
  };

  const handlePageChange = (newOffset) => {
    setPagination(prev => ({
      ...prev,
      offset: newOffset
    }));
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString();
  };

  const formatDuration = (ms) => {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`;
    return `${(ms / 60000).toFixed(2)}m`;
  };

  const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
  };

  return (
    <div className="model-audit">
      <div className="audit-header">
        <h1>Model Audit Logs</h1>
        <button onClick={fetchLogs} disabled={loading}>
          Refresh
        </button>
      </div>

      {error && (
        <div className="error-message">
          Error: {error}
        </div>
      )}

      {/* Statistics */}
      {stats && (
        <div className="audit-stats">
          <h2>Statistics</h2>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-label">Total Invocations</div>
              <div className="stat-value">{stats.totalInvocations}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Successful</div>
              <div className="stat-value success">{stats.successfulInvocations}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Failed</div>
              <div className="stat-value error">{stats.failedInvocations}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Unique Models</div>
              <div className="stat-value">{stats.uniqueModels}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Unique Users</div>
              <div className="stat-value">{stats.uniqueUsers}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Avg Execution Time</div>
              <div className="stat-value">{formatDuration(stats.averageExecutionTime)}</div>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="audit-filters">
        <h2>Filters</h2>
        <div className="filters-grid">
          <div className="filter-group">
            <label>Model ID</label>
            <input
              type="text"
              value={filters.modelId}
              onChange={(e) => handleFilterChange('modelId', e.target.value)}
              placeholder="Filter by model ID"
            />
          </div>
          <div className="filter-group">
            <label>User ID</label>
            <input
              type="text"
              value={filters.userId}
              onChange={(e) => handleFilterChange('userId', e.target.value)}
              placeholder="Filter by user ID"
            />
          </div>
          <div className="filter-group">
            <label>Start Date</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
            />
          </div>
          <div className="filter-group">
            <label>End Date</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
            />
          </div>
          <div className="filter-group">
            <label>Status</label>
            <select
              value={filters.success}
              onChange={(e) => handleFilterChange('success', e.target.value)}
            >
              <option value="">All</option>
              <option value="true">Success</option>
              <option value="false">Failed</option>
            </select>
          </div>
          <div className="filter-group">
            <button onClick={() => {
              setFilters({
                modelId: '',
                userId: '',
                startDate: '',
                endDate: '',
                success: ''
              });
            }}>
              Clear Filters
            </button>
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="audit-logs">
        <h2>Audit Logs</h2>
        {loading ? (
          <div className="loading">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div className="no-logs">No audit logs found</div>
        ) : (
          <>
            <div className="logs-table-container">
              <table className="logs-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Model ID</th>
                    <th>User ID</th>
                    <th>Tenant</th>
                    <th>Backend</th>
                    <th>Status</th>
                    <th>Execution Time</th>
                    <th>Input Size</th>
                    <th>Output Size</th>
                    <th>Error</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id} className={log.metadata.success ? 'success' : 'error'}>
                      <td>{formatDate(log.timestamp)}</td>
                      <td>{log.modelId}</td>
                      <td>{log.userId}</td>
                      <td>{log.tenant}</td>
                      <td>{log.metadata.backend}</td>
                      <td>
                        <span className={`status-badge ${log.metadata.success ? 'success' : 'error'}`}>
                          {log.metadata.success ? 'Success' : 'Failed'}
                        </span>
                      </td>
                      <td>{formatDuration(log.metadata.executionTime)}</td>
                      <td>{formatSize(log.metadata.inputSize)}</td>
                      <td>{formatSize(log.metadata.outputSize)}</td>
                      <td className="error-cell">
                        {log.metadata.error ? (
                          <span title={log.metadata.error}>{log.metadata.error.substring(0, 50)}...</span>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            {/* Pagination */}
            <div className="pagination">
              <button
                onClick={() => handlePageChange(Math.max(0, pagination.offset - pagination.limit))}
                disabled={pagination.offset === 0}
              >
                Previous
              </button>
              <span>
                Showing {pagination.offset + 1} to {Math.min(pagination.offset + pagination.limit, pagination.total)} of {pagination.total}
              </span>
              <button
                onClick={() => handlePageChange(pagination.offset + pagination.limit)}
                disabled={pagination.offset + pagination.limit >= pagination.total}
              >
                Next
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

