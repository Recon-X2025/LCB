/**
 * Tests for Edge Dashboard Component
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import EdgeDashboard from '../EdgeDashboard';

// Mock fetch
global.fetch = vi.fn();

describe('EdgeDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render loading state initially', () => {
    fetch.mockResolvedValueOnce({
      json: async () => ({ success: true, metrics: null })
    });

    render(<EdgeDashboard />);
    expect(screen.getByText(/Loading metrics/i)).toBeInTheDocument();
  });

  it('should render error state on fetch failure', async () => {
    fetch.mockRejectedValueOnce(new Error('Network error'));

    render(<EdgeDashboard />);
    
    await waitFor(() => {
      expect(screen.getByText(/Error:/i)).toBeInTheDocument();
    });
  });

  it('should render dashboard with mocked metrics', async () => {
    const mockMetrics = {
      timestamp: new Date().toISOString(),
      system: {
        cpu: {
          usage: 45.5,
          cores: 4
        },
        memory: {
          total: 8589934592, // 8GB
          used: 4294967296,   // 4GB
          free: 4294967296,   // 4GB
          usagePercent: 50.0
        },
        uptime: {
          process: 3600,
          system: 86400
        }
      },
      network: {
        connected: true,
        nodes: ['node-1', 'node-2'],
        linkQuality: {
          'node-1': {
            quality: 85,
            latency: 25,
            bandwidth: 5000000,
            packetLoss: 0.01
          },
          'node-2': {
            quality: 75,
            latency: 50,
            bandwidth: 3000000,
            packetLoss: 0.02
          }
        }
      },
      telemetry: {
        enabled: true,
        bufferSize: 10,
        pendingUpload: 5,
        uploadedCount: 15,
        archivedCount: 15
      },
      storage: {
        disk: {
          total: 107374182400, // 100GB
          used: 53687091200,   // 50GB
          free: 53687091200,   // 50GB
          usagePercent: 50.0
        }
      }
    };

    fetch.mockResolvedValueOnce({
      json: async () => ({ success: true, metrics: mockMetrics })
    });

    render(<EdgeDashboard />);

    await waitFor(() => {
      expect(screen.getByText(/Edge Dashboard/i)).toBeInTheDocument();
      expect(screen.getByText(/CPU Usage/i)).toBeInTheDocument();
      expect(screen.getByText(/Memory Usage/i)).toBeInTheDocument();
      expect(screen.getByText(/Disk Usage/i)).toBeInTheDocument();
    });

    // Check system metrics are displayed
    expect(screen.getByText(/45.5%/i)).toBeInTheDocument();
    expect(screen.getAllByText('50.0%')).toHaveLength(2);
  });

  it('should display network status when connected', async () => {
    const mockMetrics = {
      timestamp: new Date().toISOString(),
      system: {
        cpu: { usage: 0, cores: 1 },
        memory: { total: 1000, used: 500, free: 500, usagePercent: 50 },
        uptime: { process: 0, system: 0 }
      },
      network: {
        connected: true,
        nodes: ['node-1'],
        linkQuality: {
          'node-1': {
            quality: 90,
            latency: 20,
            bandwidth: 10000000,
            packetLoss: 0
          }
        }
      },
      telemetry: { enabled: false, bufferSize: 0, pendingUpload: 0 },
      storage: { disk: { total: 1000, used: 500, free: 500, usagePercent: 50 } }
    };

    fetch.mockResolvedValueOnce({
      json: async () => ({ success: true, metrics: mockMetrics })
    });

    render(<EdgeDashboard />);

    await waitFor(() => {
      expect(screen.getByText(/Connected/i)).toBeInTheDocument();
    });
  });

  it('should display telemetry status', async () => {
    const mockMetrics = {
      timestamp: new Date().toISOString(),
      system: {
        cpu: { usage: 0, cores: 1 },
        memory: { total: 1000, used: 500, free: 500, usagePercent: 50 },
        uptime: { process: 0, system: 0 }
      },
      network: { connected: false, nodes: [], linkQuality: {} },
      telemetry: {
        enabled: true,
        bufferSize: 10,
        pendingUpload: 5,
        uploadedCount: 15
      },
      storage: { disk: { total: 1000, used: 500, free: 500, usagePercent: 50 } }
    };

    fetch.mockResolvedValueOnce({
      json: async () => ({ success: true, metrics: mockMetrics })
    });

    render(<EdgeDashboard />);

    await waitFor(() => {
      expect(screen.getByText(/Buffer Size:/i)).toBeInTheDocument();
      expect(screen.getByText('Buffer Size:').nextElementSibling).toHaveTextContent('10');
      expect(screen.getByText(/Pending Upload:/i)).toBeInTheDocument();
      expect(screen.getByText('Pending Upload:').nextElementSibling).toHaveTextContent('5');
    });
  });

  it('should toggle auto-refresh', async () => {
    const mockMetrics = {
      timestamp: new Date().toISOString(),
      system: {
        cpu: { usage: 0, cores: 1 },
        memory: { total: 1000, used: 500, free: 500, usagePercent: 50 },
        uptime: { process: 0, system: 0 }
      },
      network: { connected: false, nodes: [], linkQuality: {} },
      telemetry: { enabled: false, bufferSize: 0, pendingUpload: 0 },
      storage: { disk: { total: 1000, used: 500, free: 500, usagePercent: 50 } }
    };

    fetch.mockResolvedValue({
      json: async () => ({ success: true, metrics: mockMetrics })
    });

    render(<EdgeDashboard />);

    await waitFor(() => {
      const checkbox = screen.getByRole('checkbox');
      expect(checkbox).toBeChecked();
    });
  });
});

