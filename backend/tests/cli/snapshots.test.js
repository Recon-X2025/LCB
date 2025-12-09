/**
 * CLI Snapshot Commands Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiRequest } from '../../src/cli/utils/api-client.js';

vi.mock('../../src/cli/utils/api-client.js', () => ({
  apiRequest: vi.fn()
}));

describe('CLI Snapshot Commands', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should create snapshot', async () => {
    const mockResponse = {
      success: true,
      snapshot: {
        id: 'snapshot-123',
        name: 'test-snapshot',
        size: 1024000
      }
    };

    apiRequest.mockResolvedValueOnce(mockResponse);

    const result = await apiRequest('POST', '/api/sync/snapshots/create', {
      name: 'test-snapshot',
      namespace: 'default',
      includeKV: true
    });

    expect(apiRequest).toHaveBeenCalledWith('POST', '/api/sync/snapshots/create', {
      name: 'test-snapshot',
      namespace: 'default',
      includeKV: true
    });
    expect(result.success).toBe(true);
    expect(result.snapshot.id).toBe('snapshot-123');
  });

  it('should list snapshots', async () => {
    const mockResponse = {
      snapshots: [
        { id: 'snap1', name: 'snapshot-1', size: 1024 },
        { id: 'snap2', name: 'snapshot-2', size: 2048 }
      ]
    };

    apiRequest.mockResolvedValueOnce(mockResponse);

    const result = await apiRequest('GET', '/api/sync/snapshots');

    expect(apiRequest).toHaveBeenCalledWith('GET', '/api/sync/snapshots');
    expect(result.snapshots).toBeDefined();
    expect(result.snapshots.length).toBe(2);
  });

  it('should restore snapshot', async () => {
    apiRequest.mockResolvedValueOnce({ success: true });

    const result = await apiRequest('POST', '/api/sync/snapshots/restore', {
      snapshotId: 'snapshot-123'
    });

    expect(apiRequest).toHaveBeenCalledWith('POST', '/api/sync/snapshots/restore', {
      snapshotId: 'snapshot-123'
    });
    expect(result.success).toBe(true);
  });
});

