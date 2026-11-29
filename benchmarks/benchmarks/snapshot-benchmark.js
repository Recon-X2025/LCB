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
    results.listSnapshots = await this.benchmarkListSnapshots(10);

    return results;
  }

  async benchmarkCreateSnapshot() {
    const start = Date.now();
    let errors = 0;
    let failure = null;

    try {
      const response = await apiFetch(`${this.apiBase}/sync/snapshots/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: `benchmark-snapshot-${Date.now()}`,
          description: 'Benchmark snapshot',
          includes: { kv: true, queue: true, plugins: false, functions: false, users: false, cluster: false, containers: false, packages: false }
        })
      });
      if (!response.ok) errors++;
    } catch (err) {
      errors++;
      failure = err.message;
    }

    const duration = Date.now() - start;
    return {
      operations: 1,
      duration,
      throughput: (1 / duration) * 1000,
      errors,
      failure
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
          includes: { kv: true, queue: false, plugins: false, functions: false, users: false, cluster: false, containers: false, packages: false }
        })
      });
      const createData = await createResponse.json();
      snapshotId = createData.snapshot?.id;
    } catch (err) {
      return { operations: 0, duration: 0, throughput: 0, errors: 1, failure: err.message };
    }

    if (!snapshotId) {
      return { operations: 0, duration: 0, throughput: 0, errors: 1, failure: 'Snapshot creation returned no snapshot ID' };
    }

    const start = Date.now();
    let errors = 0;
    let failure = null;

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
      failure = err.message;
    }

    const duration = Date.now() - start;
    return {
      operations: 1,
      duration,
      throughput: (1 / duration) * 1000,
      errors,
      failure
    };
  }

  async benchmarkListSnapshots(count) {
    // Create multiple snapshots outside the timed list operation.
    let errors = 0;
    const failures = [];
    for (let i = 0; i < count; i++) {
      try {
        await apiFetch(`${this.apiBase}/sync/snapshots/create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            name: `benchmark-list-${i}-${Date.now()}`,
            includes: { kv: true }
          })
        });
      } catch (err) {
        errors++;
        failures.push(err.message);
      }
    }

    const start = Date.now();

    try {
      const response = await apiFetch(`${this.apiBase}/sync/snapshots`, {
        credentials: 'include'
      });
      if (!response.ok) errors++;
    } catch (err) {
      errors++;
      failures.push(err.message);
    }

    const duration = Date.now() - start;
    return {
      operations: 1,
      duration,
      throughput: (1 / duration) * 1000,
      errors,
      failures
    };
  }

}
