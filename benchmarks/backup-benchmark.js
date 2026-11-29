/**
 * Internal V1 local backup benchmark.
 */

import { apiFetch } from './api-client.js';

export class BackupBenchmark {
  constructor(apiBase) {
    this.apiBase = apiBase;
    this.lastBackupId = null;
  }

  async run() {
    const results = {};
    results.createBackup = await this.benchmarkCreateBackup();
    results.verifyBackup = await this.benchmarkVerifyBackup();
    results.restoreBackup = await this.benchmarkRestoreBackup();
    results.listBackups = await this.benchmarkListBackups(3);
    return results;
  }

  async benchmarkCreateBackup() {
    const start = Date.now();
    let errors = 0;
    let failure = null;

    try {
      const response = await apiFetch(`${this.apiBase}/backup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `benchmark-backup-${Date.now()}`,
          description: 'Internal V1 performance smoke test',
          type: 'full'
        })
      });
      const data = await response.json();
      this.lastBackupId = data.backup?.id || null;
      if (!this.lastBackupId) {
        errors++;
        failure = 'Backup creation returned no backup ID';
      }
    } catch (err) {
      errors++;
      failure = err.message;
    }

    const duration = Date.now() - start;
    return {
      operations: 1,
      duration,
      throughput: duration > 0 ? 1000 / duration : 0,
      errors,
      failure
    };
  }

  async benchmarkVerifyBackup() {
    if (!this.lastBackupId) {
      return {
        operations: 0,
        duration: 0,
        throughput: 0,
        errors: 1,
        failure: 'No backup ID is available for verification'
      };
    }

    const start = Date.now();
    let errors = 0;
    let failure = null;
    try {
      const response = await apiFetch(`${this.apiBase}/backup/${encodeURIComponent(this.lastBackupId)}/verify`);
      const data = await response.json();
      if (data.success !== true) {
        errors++;
        failure = data.files?.reason || data.storage?.reason || 'Backup verification failed';
      }
    } catch (err) {
      errors++;
      failure = err.message;
    }

    const duration = Date.now() - start;
    return {
      operations: 1,
      duration,
      throughput: duration > 0 ? 1000 / duration : 0,
      errors,
      failure
    };
  }

  async benchmarkRestoreBackup() {
    if (!this.lastBackupId) {
      const created = await this.benchmarkCreateBackup();
      if (created.errors > 0 || !this.lastBackupId) {
        return {
          operations: 0,
          duration: 0,
          throughput: 0,
          errors: Math.max(1, created.errors),
          failure: created.failure || 'Could not create a backup for restore testing'
        };
      }
    }

    const start = Date.now();
    let errors = 0;
    let failure = null;

    try {
      const response = await apiFetch(`${this.apiBase}/backup/${encodeURIComponent(this.lastBackupId)}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await response.json();
      if (data.success !== true) {
        errors++;
        failure = data.message || 'Restore endpoint did not report success';
      }
    } catch (err) {
      errors++;
      failure = err.message;
    }

    const duration = Date.now() - start;
    return {
      operations: 1,
      duration,
      throughput: duration > 0 ? 1000 / duration : 0,
      errors,
      failure
    };
  }

  async benchmarkListBackups(count) {
    let errors = 0;
    const failures = [];

    for (let index = 0; index < count; index++) {
      try {
        const response = await apiFetch(`${this.apiBase}/backup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: `benchmark-list-${index}-${Date.now()}`,
            description: 'Backup list benchmark',
            type: 'full'
          })
        });
        const data = await response.json();
        if (!data.backup?.id) {
          errors++;
          failures.push('Backup creation returned no ID while preparing list benchmark');
        }
      } catch (err) {
        errors++;
        failures.push(err.message);
      }
    }

    const start = Date.now();
    try {
      const response = await apiFetch(`${this.apiBase}/backup`);
      const data = await response.json();
      if (!Array.isArray(data.backups)) {
        errors++;
        failures.push('Backup list response did not contain a backups array');
      }
    } catch (err) {
      errors++;
      failures.push(err.message);
    }

    const duration = Date.now() - start;
    return {
      operations: 1,
      duration,
      throughput: duration > 0 ? 1000 / duration : 0,
      errors,
      failures
    };
  }
}
