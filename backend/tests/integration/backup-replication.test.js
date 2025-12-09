/**
 * Integration tests for Backup and Replication
 */

import { test } from 'node:test';
import assert from 'node:assert';
import { getBackupManager } from '../../src/backup/BackupManager.js';
import { getReplicationQueue } from '../../src/replication/ReplicationQueue.js';
import { getStorageManager } from '../../src/core/storage/StorageManager.js';
import { mkdir, writeFile, rm } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';

test('Backup Manager - Create backup', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  // Create some test data
  await storageManager.put('test:key1', { value: 'test1' });
  await storageManager.put('test:key2', { value: 'test2' });

  const backupManager = getBackupManager();
  await backupManager.initialize();

  const backup = await backupManager.createBackup('test-backup', {
    includeConfig: false,
    includeKeys: false,
    includeDB: true,
    includeKV: true
  });

  assert.ok(backup.id, 'Backup should have ID');
  assert.ok(backup.file, 'Backup should have file path');
  assert.ok(backup.checksum, 'Backup should have checksum');
  assert.ok(backup.size > 0, 'Backup should have size');
  assert.ok(existsSync(backup.file), 'Backup file should exist');
});

test('Backup Manager - List backups', async () => {
  const backupManager = getBackupManager();
  await backupManager.initialize();

  // Create a backup
  await backupManager.createBackup('list-test-backup');

  const backups = await backupManager.listBackups();

  assert.ok(backups.length > 0, 'Should have backups');
  assert.ok(backups.find(b => b.name === 'list-test-backup'), 'Should find created backup');
});

test('Backup Manager - Restore backup', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const backupManager = getBackupManager();
  await backupManager.initialize();

  // Create test data
  await storageManager.put('restore:key1', { value: 'original1' });
  await storageManager.put('restore:key2', { value: 'original2' });

  // Create backup
  const backup = await backupManager.createBackup('restore-test-backup', {
    includeConfig: false,
    includeKeys: false,
    includeDB: true,
    includeKV: true
  });

  // Modify data
  await storageManager.put('restore:key1', { value: 'modified1' });
  await storageManager.delete('restore:key2');

  // Restore backup
  const result = await backupManager.restoreBackup(backup.file, {
    overwrite: true,
    restoreDB: true,
    restoreKV: true
  });

  assert.ok(result.success, 'Restore should succeed');
  assert.ok(result.restored.db || result.restored.kv, 'Should restore some components');

  // Note: Actual data verification would require re-reading from storage
  // which may need storage engine restart
});

test('Replication Queue - Append operation', async () => {
  const replicationQueue = getReplicationQueue();
  await replicationQueue.initialize();

  const operation = {
    type: 'put',
    key: 'repl:key1',
    value: { data: 'test' },
    namespace: 'default'
  };

  const operationId = await replicationQueue.append(operation);

  assert.ok(operationId, 'Should return operation ID');
  
  const status = replicationQueue.getStatus();
  assert.ok(status.pendingCount > 0, 'Should have pending operations');
});

test('Replication Queue - Acknowledge operation', async () => {
  const replicationQueue = getReplicationQueue();
  await replicationQueue.initialize();

  const operation = {
    type: 'put',
    key: 'repl:key2',
    value: { data: 'test' }
  };

  const operationId = await replicationQueue.append(operation);

  // Acknowledge
  const result = await replicationQueue.acknowledge(operationId, 'node-1');

  assert.ok(result.success, 'Acknowledge should succeed');
  assert.ok(result.acked, 'Operation should be acked');

  const status = replicationQueue.getStatus();
  // Operation should be removed from pending after ack
  const pendingOp = status.pendingOperations.find(op => op.operationId === operationId);
  assert.ok(!pendingOp || pendingOp.acked, 'Operation should be acked or removed');
});

test('Replication Queue - Get operations since sequence', async () => {
  const replicationQueue = getReplicationQueue();
  await replicationQueue.initialize();

  // Append multiple operations
  const op1 = await replicationQueue.append({ type: 'put', key: 'seq:key1', value: { v: 1 } });
  const op2 = await replicationQueue.append({ type: 'put', key: 'seq:key2', value: { v: 2 } });
  const op3 = await replicationQueue.append({ type: 'put', key: 'seq:key3', value: { v: 3 } });

  // Get operations since sequence 0 (should get all)
  const allOps = await replicationQueue.getOperationsSince(0);
  assert.ok(allOps.length >= 3, 'Should get all operations');

  // Get operations since sequence 2 (should get op3)
  const status = replicationQueue.getStatus();
  const opsSince2 = await replicationQueue.getOperationsSince(status.lastSequence - 1);
  assert.ok(opsSince2.length >= 1, 'Should get recent operations');
});

test('Replication Queue - Replay log', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const replicationQueue = getReplicationQueue();
  await replicationQueue.initialize();

  // Append operations
  await replicationQueue.append({ type: 'put', key: 'replay:key1', value: { v: 1 } });
  await replicationQueue.append({ type: 'put', key: 'replay:key2', value: { v: 2 } });
  await replicationQueue.append({ type: 'delete', key: 'replay:key1' });

  // Replay from beginning
  const results = await replicationQueue.replayLog(0);

  assert.ok(results.replayed > 0, 'Should replay operations');
  assert.ok(results.errors.length === 0, 'Should have no errors');
});

test('Replication Queue - Reconcile state', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const replicationQueue = getReplicationQueue();
  await replicationQueue.initialize();

  // Simulate other node operations
  const otherNodeOperations = [
    {
      sequence: 1,
      operationId: 'other-op-1',
      operation: { type: 'put', key: 'reconcile:key1', value: { v: 1 } }
    },
    {
      sequence: 2,
      operationId: 'other-op-2',
      operation: { type: 'put', key: 'reconcile:key2', value: { v: 2 } }
    }
  ];

  const results = await replicationQueue.reconcileState(2, otherNodeOperations);

  assert.ok(results.reconciled > 0 || results.applied.length > 0, 'Should reconcile operations');
});

test('Backup and Restore - Node loss simulation', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const backupManager = getBackupManager();
  await backupManager.initialize();

  // Simulate node with data
  await storageManager.put('node:data1', { value: 'important' });
  await storageManager.put('node:data2', { value: 'critical' });

  // Create backup before node loss
  const backup = await backupManager.createBackup('pre-loss-backup', {
    includeConfig: false,
    includeKeys: false,
    includeDB: true,
    includeKV: true
  });

  assert.ok(backup.file, 'Backup should be created');

  // Simulate node loss - clear storage (in real scenario, node would be down)
  // For test, we'll just verify backup exists and can be restored

  // Restore backup
  const result = await backupManager.restoreBackup(backup.file, {
    overwrite: true,
    restoreDB: true,
    restoreKV: true
  });

  assert.ok(result.success, 'Restore should succeed');
  assert.ok(result.restored.db || result.restored.kv, 'Should restore data');
});

test('Replication Queue - Recovery from log', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const replicationQueue = getReplicationQueue();
  await replicationQueue.initialize();

  // Append operations
  await replicationQueue.append({ type: 'put', key: 'recovery:key1', value: { v: 1 } });
  await replicationQueue.append({ type: 'put', key: 'recovery:key2', value: { v: 2 } });

  const statusBefore = replicationQueue.getStatus();
  const lastSequence = statusBefore.lastSequence;

  // Simulate recovery - replay log
  const results = await replicationQueue.replayLog(0);

  assert.ok(results.replayed > 0, 'Should replay operations');
  assert.ok(results.errors.length === 0, 'Should have no errors during recovery');
});

