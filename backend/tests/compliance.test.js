/**
 * Unit tests for Policy Engine and Compliance
 */

import { test } from 'node:test';
import assert from 'node:assert';
import { getPolicyEngine } from '../src/compliance/PolicyEngine.js';
import { getComplianceProfiles } from '../src/compliance/ComplianceProfiles.js';
import { getRetentionJob } from '../src/compliance/RetentionJob.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { getAuditLogger } from '../src/audit/AuditLogger.js';

test('Compliance Profiles - Get all profiles', async () => {
  const profiles = getComplianceProfiles();
  const allProfiles = profiles.getAllProfiles();

  assert.ok(allProfiles.length >= 3, 'Should have at least 3 profiles');
  assert.ok(allProfiles.find(p => p.name === 'default'), 'Should have default profile');
  assert.ok(allProfiles.find(p => p.name === 'gdpr-lite'), 'Should have gdpr-lite profile');
  assert.ok(allProfiles.find(p => p.name === 'hipaa-lite'), 'Should have hipaa-lite profile');
});

test('Compliance Profiles - Profile properties', async () => {
  const profiles = getComplianceProfiles();
  
  const defaultProfile = profiles.getProfile('default');
  assert.ok(defaultProfile, 'Default profile should exist');
  assert.strictEqual(defaultProfile.retentionDays, 365, 'Default retention should be 365 days');
  assert.strictEqual(defaultProfile.encryptionOfMetadata, false, 'Default encryption should be false');

  const gdprProfile = profiles.getProfile('gdpr-lite');
  assert.ok(gdprProfile, 'GDPR profile should exist');
  assert.strictEqual(gdprProfile.retentionDays, 90, 'GDPR retention should be 90 days');
  assert.strictEqual(gdprProfile.encryptionOfMetadata, true, 'GDPR encryption should be true');

  const hipaaProfile = profiles.getProfile('hipaa-lite');
  assert.ok(hipaaProfile, 'HIPAA profile should exist');
  assert.strictEqual(hipaaProfile.retentionDays, 2555, 'HIPAA retention should be 7 years');
  assert.strictEqual(hipaaProfile.encryptionOfMetadata, true, 'HIPAA encryption should be true');
});

test('Policy Engine - Initialize and load profile', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const policyEngine = getPolicyEngine();
  await policyEngine.initialize();

  const currentProfile = policyEngine.getCurrentProfile();
  assert.ok(currentProfile, 'Should have a current profile');
  assert.ok(['default', 'gdpr-lite', 'hipaa-lite'].includes(currentProfile), 'Should be a valid profile');

  const effectiveRules = policyEngine.getEffectiveRules();
  assert.ok(effectiveRules.rules.length > 0, 'Should have rules loaded');
});

test('Policy Engine - Switch profile', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const policyEngine = getPolicyEngine();
  await policyEngine.initialize();

  // Switch to GDPR profile
  await policyEngine.loadProfileRules('gdpr-lite');
  assert.strictEqual(policyEngine.getCurrentProfile(), 'gdpr-lite', 'Profile should be switched');

  const effectiveRules = policyEngine.getEffectiveRules();
  assert.ok(effectiveRules.rules.length > 0, 'Should have GDPR rules');
});

test('Policy Engine - Evaluate retention rule', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const policyEngine = getPolicyEngine();
  await policyEngine.initialize();

  const rule = {
    name: 'test-retention',
    type: 'retention',
    enabled: true,
    retentionDays: 30
  };

  // Test compliant data (within retention period)
  const compliantResult = policyEngine.evaluateRule(rule, {
    dataAge: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString() // 10 days old
  });
  assert.strictEqual(compliantResult.result, 'compliant', 'Should be compliant');

  // Test non-compliant data (exceeds retention period)
  const violationResult = policyEngine.evaluateRule(rule, {
    dataAge: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString() // 40 days old
  });
  assert.strictEqual(violationResult.result, 'violation', 'Should be a violation');
  assert.strictEqual(violationResult.action, 'purge', 'Should recommend purge action');
});

test('Policy Engine - Evaluate encryption rule', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const policyEngine = getPolicyEngine();
  await policyEngine.initialize();

  const rule = {
    name: 'test-encryption',
    type: 'encryption',
    enabled: true,
    requireEncryption: true
  };

  // Test compliant (encrypted)
  const compliantResult = policyEngine.evaluateRule(rule, {
    isEncrypted: true,
    dataType: 'kv'
  });
  assert.strictEqual(compliantResult.result, 'compliant', 'Should be compliant');

  // Test violation (not encrypted)
  const violationResult = policyEngine.evaluateRule(rule, {
    isEncrypted: false,
    dataType: 'kv'
  });
  assert.strictEqual(violationResult.result, 'violation', 'Should be a violation');
  assert.strictEqual(violationResult.action, 'encrypt', 'Should recommend encrypt action');
});

test('Policy Engine - Evaluate access rule', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const policyEngine = getPolicyEngine();
  await policyEngine.initialize();

  const rule = {
    name: 'test-access',
    type: 'access',
    enabled: true,
    allowedRoles: ['ADMIN', 'DEV'],
    deniedRoles: ['READONLY']
  };

  // Test compliant (allowed role)
  const compliantResult = policyEngine.evaluateRule(rule, {
    userRole: 'ADMIN',
    resource: 'secrets',
    action: 'read'
  });
  assert.strictEqual(compliantResult.result, 'compliant', 'Should be compliant');

  // Test violation (denied role)
  const violationResult = policyEngine.evaluateRule(rule, {
    userRole: 'READONLY',
    resource: 'secrets',
    action: 'read'
  });
  assert.strictEqual(violationResult.result, 'violation', 'Should be a violation');
  assert.strictEqual(violationResult.action, 'deny', 'Should recommend deny action');
});

test('Retention Job - Dry-run', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const retentionJob = getRetentionJob();
  await retentionJob.initialize();

  const results = await retentionJob.runDryRun();
  
  assert.ok(results, 'Should return results');
  assert.strictEqual(results.mode, 'dry-run', 'Should be in dry-run mode');
  assert.ok(Array.isArray(results.itemsToPurge), 'Should have itemsToPurge array');
  assert.ok(typeof results.totalItems === 'number', 'Should have totalItems count');
});

test('Policy Engine - Check compliance', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const policyEngine = getPolicyEngine();
  await policyEngine.initialize();

  const compliance = await policyEngine.checkCompliance('kv', {
    dataAge: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    isEncrypted: false,
    userId: 'user-123',
    userRole: 'ADMIN'
  });

  assert.ok(compliance, 'Should return compliance check');
  assert.ok(Array.isArray(compliance.results), 'Should have results array');
  assert.strictEqual(compliance.resourceType, 'kv', 'Should have resource type');
});

test('Policy Engine - Get compliance report', async () => {
  const storageManager = getStorageManager();
  await storageManager.initialize();

  const policyEngine = getPolicyEngine();
  await policyEngine.initialize();

  const report = await policyEngine.getComplianceReport();

  assert.ok(report, 'Should return report');
  assert.ok(report.profile, 'Should have profile');
  assert.ok(report.rules, 'Should have rules');
  assert.ok(typeof report.ruleCount === 'number', 'Should have rule count');
});

