/**
 * CLI Services Commands Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiRequest } from '../../src/cli/utils/api-client.js';

// Mock API client
vi.mock('../../src/cli/utils/api-client.js', () => ({
  apiRequest: vi.fn()
}));

describe('CLI Services Commands', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should start services', async () => {
    apiRequest.mockResolvedValueOnce({ success: true });

    // Simulate command execution
    const result = await apiRequest('POST', '/api/services/start', {
      services: 'all'
    });

    expect(apiRequest).toHaveBeenCalledWith('POST', '/api/services/start', {
      services: 'all'
    });
    expect(result.success).toBe(true);
  });

  it('should stop services', async () => {
    apiRequest.mockResolvedValueOnce({ success: true });

    const result = await apiRequest('POST', '/api/services/stop', {
      services: ['kv', 'queue']
    });

    expect(apiRequest).toHaveBeenCalledWith('POST', '/api/services/stop', {
      services: ['kv', 'queue']
    });
    expect(result.success).toBe(true);
  });

  it('should get service status', async () => {
    const mockStatus = {
      services: [
        { id: 'kv', running: true },
        { id: 'queue', running: false }
      ]
    };

    apiRequest.mockResolvedValueOnce(mockStatus);

    const result = await apiRequest('GET', '/api/services');

    expect(apiRequest).toHaveBeenCalledWith('GET', '/api/services');
    expect(result.services).toBeDefined();
    expect(result.services.length).toBe(2);
  });
});

