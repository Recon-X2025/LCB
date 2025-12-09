/**
 * Integration tests for Immutable Log
 */

import { test } from 'node:test';
import assert from 'node:assert';
import { getImmutableLog } from '../../src/audit/ImmutableLog.js';
import { getStorageManager } from '../../src/core/storage/StorageManager.js';
import { rm, readFile, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';

test('Immutable Log - Initialize and generate keypair', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const immutableLog = getImmutableLog();
  await immutableLog.initialize();

  // Check that keypair was generated
  const keyPair = await immutableLog.getKeyPair();
  assert.ok(keyPair.publicKey, 'Should have public key');
  assert.ok(keyPair.privateKey, 'Should have private key');
  assert.ok(keyPair.createdAt, 'Should have creation timestamp');
});

test('Immutable Log - Append entry', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const immutableLog = getImmutableLog();
  await immutableLog.initialize();

  const entry = { event: 'test', data: 'test data' };
  const result = await immutableLog.append(entry, 'test-tenant');

  assert.ok(result.success, 'Should append successfully');
  assert.ok(result.sequence, 'Should have sequence number');
  assert.ok(result.hash, 'Should have hash');
  assert.ok(result.segment !== undefined, 'Should have segment number');
});

test('Immutable Log - Hash chaining', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const immutableLog = getImmutableLog();
  await immutableLog.initialize();

  // Append multiple entries
  const result1 = await immutableLog.append({ event: 'test1' }, 'test-tenant');
  const result2 = await immutableLog.append({ event: 'test2' }, 'test-tenant');
  const result3 = await immutableLog.append({ event: 'test3' }, 'test-tenant');

  // Read segment to verify chaining
  const segmentData = await immutableLog.readSegment(result1.segment);
  const entries = segmentData.entries.filter(e => e.tenant === 'test-tenant');

  // Verify chain continuity
  for (let i = 1; i < entries.length; i++) {
    assert.strictEqual(
      entries[i].previousHash,
      entries[i - 1].hash,
      'Hash chain should be continuous'
    );
  }
});

test('Immutable Log - Signature verification', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const immutableLog = getImmutableLog();
  await immutableLog.initialize();

  const entry = { event: 'signature-test', data: 'test' };
  const result = await immutableLog.append(entry, 'test-tenant');

  // Read segment
  const segmentData = await immutableLog.readSegment(result.segment);
  const logEntry = segmentData.entries.find(e => e.sequence === result.sequence);

  assert.ok(logEntry, 'Should find log entry');
  assert.ok(logEntry.signature, 'Entry should have signature');

  // Verify signature
  const keyPair = await immutableLog.getKeyPair();
  const entryData = {
    timestamp: logEntry.timestamp,
    tenant: logEntry.tenant,
    entry: logEntry.entry,
    previousHash: logEntry.previousHash
  };
  const isValid = immutableLog.verifySignature(
    entryData,
    logEntry.signature,
    keyPair.publicKey
  );

  assert.ok(isValid, 'Signature should be valid');
});

test('Immutable Log - Verify integrity', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const immutableLog = getImmutableLog();
  await immutableLog.initialize();

  // Append entries
  await immutableLog.append({ event: 'verify1' }, 'test-tenant');
  await immutableLog.append({ event: 'verify2' }, 'test-tenant');
  await immutableLog.append({ event: 'verify3' }, 'test-tenant');

  // Verify log
  const results = await immutableLog.verify();

  assert.ok(results.valid, 'Log should be valid');
  assert.ok(results.verifiedEntries > 0, 'Should have verified entries');
  assert.strictEqual(results.errors.length, 0, 'Should have no errors');
});

test('Immutable Log - Tamper detection', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const immutableLog = getImmutableLog();
  await immutableLog.initialize();

  // Append entry
  const result = await immutableLog.append({ event: 'tamper-test' }, 'test-tenant');

  // Read segment file
  const segmentFile = immutableLog.getSegmentFile(result.segment);
  const content = await readFile(segmentFile, 'utf-8');
  const lines = content.split('\n').filter(Boolean);

  // Find and tamper with entry
  for (let i = 0; i < lines.length; i++) {
    const entry = JSON.parse(lines[i]);
    if (entry.sequence === result.sequence) {
      // Tamper with entry data
      entry.entry.event = 'tampered';
      lines[i] = JSON.stringify(entry) + '\n';
      break;
    }
  }

  // Write tampered content back
  await writeFile(segmentFile, lines.join('\n'), 'utf-8');

  // Verify should detect tampering
  const verifyResults = await immutableLog.verify(result.segment);

  assert.ok(!verifyResults.valid, 'Tampered log should be invalid');
  assert.ok(verifyResults.errors.length > 0, 'Should have errors');
  assert.ok(verifyResults.tamperedEntries.length > 0, 'Should detect tampered entries');
});

test('Immutable Log - Chain break detection', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const immutableLog = getImmutableLog();
  await immutableLog.initialize();

  // Append entries
  const result1 = await immutableLog.append({ event: 'chain1' }, 'test-tenant');
  const result2 = await immutableLog.append({ event: 'chain2' }, 'test-tenant');

  // Read segment file
  const segmentFile = immutableLog.getSegmentFile(result1.segment);
  const content = await readFile(segmentFile, 'utf-8');
  const lines = content.split('\n').filter(Boolean);

  // Break chain by modifying previousHash
  for (let i = 0; i < lines.length; i++) {
    const entry = JSON.parse(lines[i]);
    if (entry.sequence === result2.sequence) {
      entry.previousHash = 'broken-chain-hash';
      lines[i] = JSON.stringify(entry) + '\n';
      break;
    }
  }

  // Write back
  await writeFile(segmentFile, lines.join('\n'), 'utf-8');

  // Verify should detect chain break
  const verifyResults = await immutableLog.verify(result1.segment);

  assert.ok(!verifyResults.valid, 'Chain break should be detected');
  assert.ok(verifyResults.errors.some(e => e.error.includes('Chain break')), 'Should have chain break error');
});

test('Immutable Log - Tenant immutable toggle', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const immutableLog = getImmutableLog();
  await immutableLog.initialize();

  // Disable immutable logging for tenant
  await immutableLog.setTenantImmutable('test-tenant', false);
  const disabled = await immutableLog.getTenantImmutable('test-tenant');
  assert.strictEqual(disabled, false, 'Immutable logging should be disabled');

  // Try to append - should fail
  const result = await immutableLog.append({ event: 'test' }, 'test-tenant');
  assert.strictEqual(result.success, false, 'Should not append when disabled');
  assert.ok(result.reason, 'Should have reason');

  // Enable immutable logging
  await immutableLog.setTenantImmutable('test-tenant', true);
  const enabled = await immutableLog.getTenantImmutable('test-tenant');
  assert.strictEqual(enabled, true, 'Immutable logging should be enabled');

  // Now append should work
  const result2 = await immutableLog.append({ event: 'test' }, 'test-tenant');
  assert.ok(result2.success, 'Should append when enabled');
});

test('Immutable Log - List segments', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const immutableLog = getImmutableLog();
  await immutableLog.initialize();

  // Append entries to create segments
  for (let i = 0; i < 5; i++) {
    await immutableLog.append({ event: `test${i}` }, 'test-tenant');
  }

  const segments = await immutableLog.listSegments();
  assert.ok(segments.length > 0, 'Should have segments');
  assert.ok(segments[0].number !== undefined, 'Segment should have number');
  assert.ok(segments[0].file, 'Segment should have file name');
});

test('Immutable Log - Get entries for tenant', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const immutableLog = getImmutableLog();
  await immutableLog.initialize();

  // Append entries for different tenants
  await immutableLog.append({ event: 'tenant1-event1' }, 'tenant1');
  await immutableLog.append({ event: 'tenant2-event1' }, 'tenant2');
  await immutableLog.append({ event: 'tenant1-event2' }, 'tenant1');

  const tenant1Entries = await immutableLog.getEntriesForTenant('tenant1');
  assert.ok(tenant1Entries.length >= 2, 'Should have entries for tenant1');
  assert.ok(tenant1Entries.every(e => e.tenant === 'tenant1'), 'All entries should be for tenant1');
});

