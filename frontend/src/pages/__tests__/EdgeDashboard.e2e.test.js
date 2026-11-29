/**
 * E2E Test for Edge Dashboard
 * Tests that dashboard loads with sample metrics
 * 
 * Note: This is a simplified E2E test that mocks the API.
 * For full E2E testing, use Playwright or similar tool.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import EdgeDashboard from '../EdgeDashboard';

// Mock fetch for E2E-like testing
global.fetch = vi.fn();

describe('Edge Dashboard E2E', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should load dashboard with sample metrics', async () => {
    const mockMetrics = {
      success: true,
      metrics: {
        timestamp: new Date().toISOString(),
        system: {
          cpu: {
            usage: 45.5,
            cores: 4
          },
          memory: {
            total: 8589934592,
            used: 4294967296,
            free: 4294967296,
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
            }
          }
        },
        telemetry: {
          enabled: true,
          bufferSize: 10,
          pendingUpload: 5,
          uploadedCount: 15
        },
        storage: {
          disk: {
            total: 107374182400,
            used: 53687091200,
            free: 53687091200,
            usagePercent: 50.0
          }
        }
      }
    };

    fetch.mockResolvedValueOnce({
      json: async () => mockMetrics
    });

    render(React.createElement(EdgeDashboard));

    // Wait for dashboard to load
    await waitFor(() => {
      expect(screen.getByText(/Edge Dashboard/i)).toBeInTheDocument();
    });

    // Check that metrics are displayed
    expect(screen.getByText(/CPU Usage/i)).toBeInTheDocument();
    expect(screen.getByText(/Memory Usage/i)).toBeInTheDocument();
    expect(screen.getByText(/Disk Usage/i)).toBeInTheDocument();
  });

  it('should display network status when connected', async () => {
    const mockMetrics = {
      success: true,
      metrics: {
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
              quality: 85,
              latency: 25,
              bandwidth: 5000000,
              packetLoss: 0.01
            }
          }
        },
        telemetry: { enabled: false, bufferSize: 0, pendingUpload: 0 },
        storage: { disk: { total: 1000, used: 500, free: 500, usagePercent: 50 } }
      }
    };

    fetch.mockResolvedValueOnce({
      json: async () => mockMetrics
    });

    render(React.createElement(EdgeDashboard));

    await waitFor(() => {
      expect(screen.getByText(/Network Status/i)).toBeInTheDocument();
      expect(screen.getByText(/Connected/i)).toBeInTheDocument();
    });
  });

  it('should display telemetry status', async () => {
    const mockMetrics = {
      success: true,
      metrics: {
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
      }
    };

    fetch.mockResolvedValueOnce({
      json: async () => mockMetrics
    });

    render(React.createElement(EdgeDashboard));

    await waitFor(() => {
      expect(screen.getByText(/Telemetry/i)).toBeInTheDocument();
      expect(screen.getByText(/Buffer Size:/i)).toBeInTheDocument();
    });
  });
});

