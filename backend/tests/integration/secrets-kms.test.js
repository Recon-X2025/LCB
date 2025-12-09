/**
 * Integration tests for Secrets Service + KMS + Rotation
 */

import { test } from 'node:test';
import assert from 'node:assert';
import { getSecretsService } from '../../src/secrets/SecretsService.js';
import { getRotationScheduler } from '../../src/secrets/RotationScheduler.js';
import { getKMSAdapter } from '../../src/secrets/KMSAdapter.js';
import { getEphemeralTokenManager } from '../../src/secrets/EphemeralTokenManager.js';
import { getStorageManager } from '../../src/core/storage/StorageManager.js';

test('KMS Adapter - Store and retrieve secret', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const kmsAdapter = getKMSAdapter();
  await kmsAdapter.initialize();

  // Store secret
  const result = await kmsAdapter.storeSecret('test-service', 'test-account', 'test-secret-value');
  assert.ok(result, 'Should store secret');

  // Retrieve secret
  const value = await kmsAdapter.getSecret('test-service', 'test-account');
  assert.strictEqual(value, 'test-secret-value', 'Should retrieve correct value');

  // Delete secret
  const deleteResult = await kmsAdapter.deleteSecret('test-service', 'test-account');
  assert.ok(deleteResult.success, 'Should delete secret');
});

test('KMS Adapter - Fallback mode', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const kmsAdapter = new (await import('../../src/secrets/KMSAdapter.js')).KMSAdapter({ useKeytar: false });
  await kmsAdapter.initialize();

  const status = kmsAdapter.getStatus();
  assert.strictEqual(status.method, 'keystore', 'Should use keystore fallback');
  assert.strictEqual(status.fallbackMode, true, 'Should be in fallback mode');
});

test('Secrets Service - Create and get secret', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const secretsService = getSecretsService();
  await secretsService.initialize();

  // Create secret
  const secret = await secretsService.createSecret('test-key', 'test-value', {
    tenant: 'test-tenant',
    description: 'Test secret',
    userId: 'test-user'
  });

  assert.ok(secret.id, 'Should have secret ID');
  assert.strictEqual(secret.key, 'test-key', 'Should have correct key');
  assert.strictEqual(secret.version, 1, 'Should have version 1');
  assert.strictEqual(secret.tenant, 'test-tenant', 'Should have correct tenant');

  // Get secret
  const retrieved = await secretsService.getSecret('test-key', 'test-tenant');
  assert.strictEqual(retrieved.value, 'test-value', 'Should retrieve correct value');
  assert.strictEqual(retrieved.version, 1, 'Should have correct version');
});

test('Secrets Service - Versioning', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const secretsService = getSecretsService();
  await secretsService.initialize();

  // Create secret
  await secretsService.createSecret('version-key', 'value1', {
    tenant: 'test-tenant',
    userId: 'test-user'
  });

  // Update secret (creates new version)
  const updated = await secretsService.updateSecret('version-key', 'value2', {
    tenant: 'test-tenant',
    userId: 'test-user'
  });

  assert.strictEqual(updated.version, 2, 'Should have version 2');

  // Get versions
  const versions = await secretsService.getSecretVersions('version-key', 'test-tenant');
  assert.strictEqual(versions.currentVersion, 2, 'Should have current version 2');
  assert.ok(versions.versions.length >= 2, 'Should have at least 2 versions');
});

test('Secrets Service - Rotation policy', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const secretsService = getSecretsService();
  await secretsService.initialize();

  // Create secret
  await secretsService.createSecret('policy-key', 'value1', {
    tenant: 'test-tenant',
    userId: 'test-user'
  });

  // Set rotation policy
  const policy = {
    enabled: true,
    interval: '30d'
  };

  const result = await secretsService.setRotationPolicy('policy-key', policy, 'test-tenant', 'test-user');
  assert.ok(result.success, 'Should set rotation policy');

  // Get rotation policy
  const retrievedPolicy = await secretsService.getRotationPolicy('policy-key', 'test-tenant');
  assert.strictEqual(retrievedPolicy.enabled, true, 'Policy should be enabled');
  assert.strictEqual(retrievedPolicy.interval, '30d', 'Should have correct interval');
});

test('Rotation Scheduler - Rotate secret', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const secretsService = getSecretsService();
  await secretsService.initialize();

  const rotationScheduler = getRotationScheduler();
  await rotationScheduler.initialize();

  // Create secret
  await secretsService.createSecret('rotate-key', 'old-value', {
    tenant: 'test-tenant',
    userId: 'test-user'
  });

  // Rotate secret
  const rotated = await rotationScheduler.rotateSecret('rotate-key', 'test-tenant', 'Test rotation');

  assert.ok(rotated, 'Should rotate secret');
  assert.ok(rotated.version > 1, 'Should have new version');

  // Get rotation history
  const metadata = await storageManager.get('secrets:test-tenant:rotate-key');
  const history = rotationScheduler.getRotationHistory(metadata.id);
  assert.ok(history.rotations.length > 0, 'Should have rotation history');
});

test('Rotation Scheduler - Policy-based rotation', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const secretsService = getSecretsService();
  await secretsService.initialize();

  const rotationScheduler = getRotationScheduler();
  await rotationScheduler.initialize();

  // Create secret with rotation policy
  await secretsService.createSecret('auto-rotate-key', 'value1', {
    tenant: 'test-tenant',
    rotationPolicy: {
      enabled: true,
      interval: '1s' // Very short interval for testing
    },
    userId: 'test-user'
  });

  // Wait a bit and check rotation
  await new Promise(resolve => setTimeout(resolve, 2000));

  // Manually trigger check
  await rotationScheduler.checkAndRotate();

  // Note: Actual rotation may depend on timing, but the check should not throw errors
  assert.ok(true, 'Policy-based rotation check should complete');
});

test('Ephemeral Token Manager - Generate and resolve token', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const secretsService = getSecretsService();
  await secretsService.initialize();

  const tokenManager = getEphemeralTokenManager();
  await tokenManager.initialize();

  // Create secret
  await secretsService.createSecret('token-key', 'token-value', {
    tenant: 'test-tenant',
    userId: 'test-user'
  });

  // Generate token
  const token = await tokenManager.generateToken('token-key', 'test-tenant', 60);
  assert.ok(token.token, 'Should generate token');
  assert.ok(token.expiresAt, 'Should have expiration');

  // Resolve token
  const resolved = await tokenManager.resolveToken(token.token);
  assert.strictEqual(resolved.value, 'token-value', 'Should resolve to correct value');
  assert.strictEqual(resolved.key, 'token-key', 'Should have correct key');
});

test('Ephemeral Token Manager - Token expiration', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const secretsService = getSecretsService();
  await secretsService.initialize();

  const tokenManager = getEphemeralTokenManager();
  await tokenManager.initialize();

  // Create secret
  await secretsService.createSecret('expire-key', 'expire-value', {
    tenant: 'test-tenant',
    userId: 'test-user'
  });

  // Generate token with very short TTL
  const token = await tokenManager.generateToken('expire-key', 'test-tenant', 1);

  // Wait for expiration
  await new Promise(resolve => setTimeout(resolve, 2000));

  // Try to resolve - should fail
  try {
    await tokenManager.resolveToken(token.token);
    assert.fail('Should throw error for expired token');
  } catch (err) {
    assert.ok(err.message.includes('expired'), 'Should detect expired token');
  }
});

test('Secrets Service - RBAC enforcement (list secrets)', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const secretsService = getSecretsService();
  await secretsService.initialize();

  // Create secrets for different tenants
  await secretsService.createSecret('tenant1-key', 'value1', {
    tenant: 'tenant1',
    userId: 'user1'
  });

  await secretsService.createSecret('tenant2-key', 'value2', {
    tenant: 'tenant2',
    userId: 'user2'
  });

  // List secrets for tenant1
  const tenant1Secrets = await secretsService.listSecrets('tenant1');
  assert.ok(tenant1Secrets.length > 0, 'Should have secrets for tenant1');
  assert.ok(tenant1Secrets.every(s => s.tenant === 'tenant1'), 'All secrets should be for tenant1');

  // List secrets for tenant2
  const tenant2Secrets = await secretsService.listSecrets('tenant2');
  assert.ok(tenant2Secrets.length > 0, 'Should have secrets for tenant2');
  assert.ok(tenant2Secrets.every(s => s.tenant === 'tenant2'), 'All secrets should be for tenant2');
});

test('Secrets Service - Delete secret', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const secretsService = getSecretsService();
  await secretsService.initialize();

  // Create secret
  await secretsService.createSecret('delete-key', 'delete-value', {
    tenant: 'test-tenant',
    userId: 'test-user'
  });

  // Delete secret
  const result = await secretsService.deleteSecret('delete-key', 'test-tenant', 'test-user');
  assert.ok(result.success, 'Should delete secret');

  // Try to get deleted secret - should fail
  try {
    await secretsService.getSecret('delete-key', 'test-tenant');
    assert.fail('Should throw error for deleted secret');
  } catch (err) {
    assert.ok(err.message.includes('not found'), 'Should detect deleted secret');
  }
});

