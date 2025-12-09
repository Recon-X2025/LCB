/**
 * Notebook Page
 * Optional Jupyter-lite integration for offline data exploration
 */

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import './Notebook.css';

export default function Notebook() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  // Fetch notebook status
  const { data: status, isLoading } = useQuery({
    queryKey: ['notebook', 'status'],
    queryFn: async () => {
      const response = await fetch('/api/notebook/status', {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error('Failed to fetch notebook status');
      }
      const data = await response.json();
      return data;
    },
    refetchInterval: 5000 // Poll every 5 seconds
  });

  // Enable notebook mutation
  const enableMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/notebook/enable', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to enable notebook');
      }
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['notebook', 'status']);
      setEnabled(true);
    }
  });

  // Disable notebook mutation
  const disableMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/notebook/disable', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to disable notebook');
      }
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['notebook', 'status']);
      setEnabled(false);
    }
  });

  useEffect(() => {
    if (status) {
      setEnabled(status.enabled);
      setLoading(false);
    }
  }, [status]);

  if (isLoading || loading) {
    return (
      <div className="notebook-container">
        <div className="notebook-loading">
          <p>Loading notebook status...</p>
        </div>
      </div>
    );
  }

  if (!enabled) {
    return (
      <div className="notebook-container">
        <div className="notebook-disabled">
          <h2>📓 Notebook Runtime</h2>
          <p>The notebook runtime is currently disabled.</p>
          <p>Enable it to use Jupyter-lite for offline data exploration.</p>
          
          <button
            className="notebook-enable-btn"
            onClick={() => enableMutation.mutate()}
            disabled={enableMutation.isPending}
          >
            {enableMutation.isPending ? 'Enabling...' : 'Enable Notebook'}
          </button>
          
          {enableMutation.isError && (
            <div className="notebook-error">
              Error: {enableMutation.error?.response?.data?.error || enableMutation.error.message}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="notebook-container">
      <div className="notebook-header">
        <h2>📓 Notebook Runtime</h2>
        <div className="notebook-status">
          <span className="status-badge enabled">Enabled</span>
          {status?.url && (
            <a
              href={status.url}
              target="_blank"
              rel="noopener noreferrer"
              className="notebook-link"
            >
              Open Notebook →
            </a>
          )}
        </div>
      </div>

      <div className="notebook-info">
        <p>Jupyter-lite is running locally for offline data exploration.</p>
        {status?.url && (
          <p>
            Access the notebook at:{' '}
            <a href={status.url} target="_blank" rel="noopener noreferrer">
              {status.url}
            </a>
          </p>
        )}
      </div>

      <div className="notebook-actions">
        <button
          className="notebook-disable-btn"
          onClick={() => {
            if (window.confirm('Are you sure you want to disable the notebook runtime?')) {
              disableMutation.mutate();
            }
          }}
          disabled={disableMutation.isPending}
        >
          {disableMutation.isPending ? 'Disabling...' : 'Disable Notebook'}
        </button>
      </div>

      {disableMutation.isError && (
        <div className="notebook-error">
          Error: {disableMutation.error?.response?.data?.error || disableMutation.error.message}
        </div>
      )}

      <div className="notebook-iframe-container">
        {status?.url && (
          <iframe
            src={status.url}
            title="Jupyter Notebook"
            className="notebook-iframe"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        )}
      </div>
    </div>
  );
}

