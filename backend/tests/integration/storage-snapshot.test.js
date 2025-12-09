/**
 * Integration tests for storage snapshots
 */

import { test } from 'node:test';
import assert from 'node:assert';
import { getStorageManager } from '../../src/core/storage/StorageManager.js';
import { getSnapshotManager } from '../../src/core/storage/SnapshotManager.js';

test('Storage Snapshot - Create snapshot', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const snapshotManager = getSnapshotManager();
  await snapshotManager.initialize();

  // Create some test data
  const namespace = 'test-namespace';
  await storageManager.put(`${namespace}:key1`, { value: 'test1' }, { tier: 'hot' });
  await storageManager.put(`${namespace}:key2`, { value: 'test2' }, { tier: 'warm' });
  await storageManager.put(`${namespace}:key3`, { value: 'test3' }, { tier: 'cold' });

  // Create snapshot
  const snapshot = await snapshotManager.createSnapshot(namespace, {
    name: 'test-snapshot',
    description: 'Test snapshot'
  });

  assert.ok(snapshot.id, 'Snapshot should have ID');
  assert.strictEqual(snapshot.namespace, namespace, 'Snapshot should have correct namespace');
  assert.strictEqual(snapshot.keyCount, 3, 'Snapshot should have 3 keys');
  assert.ok(snapshot.checksum, 'Snapshot should have checksum');
});

test('Storage Snapshot - List snapshots', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const snapshotManager = getSnapshotManager();
  await snapshotManager.initialize();

  // Create multiple snapshots
  const namespace = 'test-namespace-2';
  await storageManager.put(`${namespace}:key1`, { value: 'test1' });

  const snapshot1 = await snapshotManager.createSnapshot(namespace, { name: 'snapshot-1' });
  const snapshot2 = await snapshotManager.createSnapshot(namespace, { name: 'snapshot-2' });

  // List all snapshots
  const allSnapshots = await snapshotManager.listSnapshots();
  assert.ok(allSnapshots.length >= 2, 'Should have at least 2 snapshots');

  // List snapshots for namespace
  const namespaceSnapshots = await snapshotManager.listSnapshots(namespace);
  assert.ok(namespaceSnapshots.length >= 2, 'Should have snapshots for namespace');
});

test('Storage Snapshot - Restore snapshot', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const snapshotManager = getSnapshotManager();
  await snapshotManager.initialize();

  // Create test data
  const namespace = 'test-namespace-3';
  await storageManager.put(`${namespace}:key1`, { value: 'original1' });
  await storageManager.put(`${namespace}:key2`, { value: 'original2' });

  // Create snapshot
  const snapshot = await snapshotManager.createSnapshot(namespace, { name: 'restore-test' });

  // Modify data
  await storageManager.put(`${namespace}:key1`, { value: 'modified1' });
  await storageManager.delete(`${namespace}:key2`);

  // Verify modifications
  const modified1 = await storageManager.get(`${namespace}:key1`);
  assert.strictEqual(modified1.value, 'modified1', 'Data should be modified');
  const deleted2 = await storageManager.get(`${namespace}:key2`);
  assert.strictEqual(deleted2, null, 'Key2 should be deleted');

  // Restore snapshot
  const result = await snapshotManager.restoreSnapshot(snapshot.id, { overwrite: true });

  assert.strictEqual(result.restored, 2, 'Should restore 2 keys');
  assert.strictEqual(result.errors, 0, 'Should have no errors');

  // Verify restoration
  const restored1 = await storageManager.get(`${namespace}:key1`);
  assert.strictEqual(restored1.value, 'original1', 'Key1 should be restored');
  const restored2 = await storageManager.get(`${namespace}:key2`);
  assert.strictEqual(restored2.value, 'original2', 'Key2 should be restored');
});

test('Storage Snapshot - Write -> Snapshot -> Restore cycle', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const snapshotManager = getSnapshotManager();
  await snapshotManager.initialize();

  const namespace = 'test-cycle';

  // Step 1: Write initial data
  await storageManager.put(`${namespace}:step1`, { step: 1, data: 'initial' }, { tier: 'hot' });
  await storageManager.put(`${namespace}:step2`, { step: 2, data: 'initial' }, { tier: 'warm' });

  // Step 2: Create snapshot
  const snapshot = await snapshotManager.createSnapshot(namespace, { name: 'cycle-test' });
  assert.ok(snapshot.id, 'Snapshot should be created');

  // Step 3: Write more data
  await storageManager.put(`${namespace}:step3`, { step: 3, data: 'new' }, { tier: 'cold' });
  await storageManager.put(`${namespace}:step1`, { step: 1, data: 'modified' }, { tier: 'hot' });

  // Step 4: Verify new state
  const step1Modified = await storageManager.get(`${namespace}:step1`);
  assert.strictEqual(step1Modified.data, 'modified', 'Step1 should be modified');
  const step3New = await storageManager.get(`${namespace}:step3`);
  assert.strictEqual(step3New.data, 'new', 'Step3 should exist');

  // Step 5: Restore snapshot
  const restoreResult = await snapshotManager.restoreSnapshot(snapshot.id, { overwrite: true });

  // Step 6: Verify restored state
  const step1Restored = await storageManager.get(`${namespace}:step1`);
  assert.strictEqual(step1Restored.data, 'initial', 'Step1 should be restored to initial');
  const step2Restored = await storageManager.get(`${namespace}:step2`);
  assert.strictEqual(step2Restored.data, 'initial', 'Step2 should be restored');
  const step3AfterRestore = await storageManager.get(`${namespace}:step3`);
  // Step3 should still exist (snapshot only restores keys that were in snapshot)
  assert.ok(step3AfterRestore, 'Step3 should still exist after restore');
});

test('Storage Tiers - Tier assignment and usage', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  // Write data with different tiers
  await storageManager.put('hot:key1', { data: 'hot' }, { tier: 'hot' });
  await storageManager.put('warm:key1', { data: 'warm' }, { tier: 'warm' });
  await storageManager.put('cold:key1', { data: 'cold' }, { tier: 'cold' });
  await storageManager.put('archive:key1', { data: 'archive' }, { tier: 'archive' });

  // Get tier usage
  const tierUsage = storageManager.getTierUsage();

  assert.strictEqual(tierUsage.hot.keys, 1, 'Should have 1 hot key');
  assert.strictEqual(tierUsage.warm.keys, 1, 'Should have 1 warm key');
  assert.strictEqual(tierUsage.cold.keys, 1, 'Should have 1 cold key');
  assert.strictEqual(tierUsage.archive.keys, 1, 'Should have 1 archive key');

  // Get tier for a key
  const hotTier = storageManager.getTier('hot:key1');
  assert.strictEqual(hotTier, 'hot', 'Key should be in hot tier');

  // Set tier
  await storageManager.setTier('hot:key1', 'warm');
  const newTier = storageManager.getTier('hot:key1');
  assert.strictEqual(newTier, 'warm', 'Tier should be updated');
});

test('Storage Snapshot - Delete snapshot', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const snapshotManager = getSnapshotManager();
  await snapshotManager.initialize();

  const namespace = 'test-delete';
  await storageManager.put(`${namespace}:key1`, { value: 'test' });

  const snapshot = await snapshotManager.createSnapshot(namespace, { name: 'delete-test' });

  // Delete snapshot
  const result = await snapshotManager.deleteSnapshot(snapshot.id);
  assert.ok(result.success, 'Snapshot should be deleted');

  // Verify snapshot is gone
  const deletedSnapshot = await snapshotManager.getSnapshot(snapshot.id);
  assert.strictEqual(deletedSnapshot, null, 'Snapshot should not exist');
});

