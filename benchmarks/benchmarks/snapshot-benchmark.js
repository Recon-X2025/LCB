/**
 * Snapshot Benchmark
 */

import { apiFetch } from '../api-client.js';

export class SnapshotBenchmark {
  constructor(apiBase) {
    this.apiBase = apiBase;
  }

  async run() {
    const results = {};

    // Create snapshot with data
    results.createSnapshot = await this.benchmarkCreateSnapshot();
    
    // Restore snapshot
    results.restoreSnapshot = await this.benchmarkRestoreSnapshot();
    
    // List snapshots
    results.listSnapshots = await this.benchmarkListSnapshots(100);

    return results;
  }

  async benchmarkCreateSnapshot() {
    // Pre-populate some data
    await this.prePopulateData(100);

    const start = Date.now();
    let errors = 0;

    try {
      const response = await apiFetch(`${this.apiBase}/sync/snapshots/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: `benchmark-snapshot-${Date.now()}`,
          description: 'Benchmark snapshot',
          includeKV: true,
          includeQueue: true,
          includeFunctions: false,
          includePlugins: false
        })
      });
      if (!response.ok) errors++;
    } catch (err) {
      errors++;
    }

    const duration = Date.now() - start;
    return {
      operations: 1,
      duration,
      throughput: (1 / duration) * 1000,
      errors
    };
  }

  async benchmarkRestoreSnapshot() {
    // Create a snapshot first
    let snapshotId = null;
    try {
      const createResponse = await apiFetch(`${this.apiBase}/sync/snapshots/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: `benchmark-restore-${Date.now()}`,
          includeKV: true
        })
      });
      const createData = await createResponse.json();
      snapshotId = createData.snapshot?.id;
    } catch (err) {
      return { operations: 0, duration: 0, throughput: 0, errors: 1 };
    }

    if (!snapshotId) {
      return { operations: 0, duration: 0, throughput: 0, errors: 1 };
    }

    const start = Date.now();
    let errors = 0;

    try {
      const response = await apiFetch(`${this.apiBase}/sync/snapshots/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ snapshotId })
      });
      if (!response.ok) errors++;
    } catch (err) {
      errors++;
    }

    const duration = Date.now() - start;
    return {
      operations: 1,
      duration,
      throughput: (1 / duration) * 1000,
      errors
    };
  }

  async benchmarkListSnapshots(count) {
    // Create multiple snapshots
    for (let i = 0; i < count; i++) {
      await apiFetch(`${this.apiBase}/sync/snapshots/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: `benchmark-list-${i}-${Date.now()}`,
          includeKV: true
        })
      }).catch(() => {});
    }

    const start = Date.now();
    let errors = 0;

    try {
      const response = await apiFetch(`${this.apiBase}/sync/snapshots`, {
        credentials: 'include'
      });
      if (!response.ok) errors++;
    } catch (err) {
      errors++;
    }

    const duration = Date.now() - start;
    return {
      operations: 1,
      duration,
      throughput: (1 / duration) * 1000,
      errors
    };
  }

  async prePopulateData(count) {
    const promises = [];
    for (let i = 0; i < count; i++) {
      promises.push(
        apiFetch(`${this.apiBase}/kv-store/benchmark:snapshot:${i}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ value: { index: i, data: 'x'.repeat(1000) } })
        }).catch(() => {})
      );
    }
    await Promise.all(promises);
  }
}

