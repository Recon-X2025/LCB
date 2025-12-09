/**
 * Security Checklist Automated Verification Test
 * Non-destructive security checks
 */

import { describe, it, before } from 'mocha';
import { expect } from 'chai';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { getKMSEdge } from '../src/crypto/kms-edge.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';

describe('Security Checklist Verification', () => {
  let projectRoot;
  let storageManager;

  before(async () => {
    projectRoot = process.cwd();
    storageManager = getStorageManager();
    await storageManager.initialize();
  });

  describe('Keystore Integrity', () => {
    it('should verify main keystore integrity', async () => {
      const keystorePath = join(projectRoot, 'backend/data/keystore.json');
      
      if (existsSync(keystorePath)) {
        // Verify JSON validity
        const keystoreData = readFileSync(keystorePath, 'utf-8');
        expect(() => JSON.parse(keystoreData)).to.not.throw();

        // Verify structure
        const keystore = JSON.parse(keystoreData);
        expect(keystore).to.be.an('object');
      }
    });

    it('should verify KMS Edge keystore integrity', async () => {
      const kmsEdge = getKMSEdge({
        hardwareBacked: false,
        fipsMode: false
      });

      await kmsEdge.initialize();

      const result = await kmsEdge.verifyKeystoreIntegrity();

      expect(result).to.have.property('valid');
      expect(result).to.have.property('errors');
      expect(result).to.have.property('warnings');

      // Should not have critical errors
      expect(result.errors.length).to.equal(0);
    });
  });

  describe('Crypto Module Availability', () => {
    it('should have Node.js crypto module', () => {
      const crypto = require('crypto');
      expect(crypto).to.not.be.null;
      expect(crypto.createCipheriv).to.be.a('function');
      expect(crypto.createDecipheriv).to.be.a('function');
    });

    it('should support AES-256-GCM', () => {
      const crypto = require('crypto');
      const key = crypto.randomBytes(32);
      const iv = crypto.randomBytes(16);
      
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      expect(cipher).to.not.be.null;
    });
  });

  describe('Key Generation', () => {
    it('should generate secure keys', async () => {
      const kmsEdge = getKMSEdge({
        hardwareBacked: false,
        fipsMode: false
      });

      await kmsEdge.initialize();

      const result = await kmsEdge.generateKey('checklist-test-key', {
        algorithm: 'AES-256'
      });

      expect(result.key).to.have.length(32); // 256 bits = 32 bytes
    });

    it('should generate unique keys', async () => {
      const kmsEdge = getKMSEdge({
        hardwareBacked: false,
        fipsMode: false
      });

      await kmsEdge.initialize();

      const key1 = await kmsEdge.generateKey('unique-key-1', { algorithm: 'AES-256' });
      const key2 = await kmsEdge.generateKey('unique-key-2', { algorithm: 'AES-256' });

      expect(key1.key).to.not.deep.equal(key2.key);
    });
  });

  describe('Encryption Security', () => {
    it('should use authenticated encryption', async () => {
      const kmsEdge = getKMSEdge({
        hardwareBacked: false,
        fipsMode: false
      });

      await kmsEdge.initialize();
      await kmsEdge.generateKey('auth-test-key', { algorithm: 'AES-256' });

      const encrypted = await kmsEdge.encrypt('auth-test-key', 'test data');

      expect(encrypted).to.have.property('authTag');
      expect(encrypted.authTag).to.be.a('string');
      expect(encrypted.authTag.length).to.be.greaterThan(0);
    });

    it('should use unique IVs', async () => {
      const kmsEdge = getKMSEdge({
        hardwareBacked: false,
        fipsMode: false
      });

      await kmsEdge.initialize();
      await kmsEdge.generateKey('iv-test-key', { algorithm: 'AES-256' });

      const encrypted1 = await kmsEdge.encrypt('iv-test-key', 'test data');
      const encrypted2 = await kmsEdge.encrypt('iv-test-key', 'test data');

      expect(encrypted1.iv).to.not.equal(encrypted2.iv);
    });
  });

  describe('FIPS Mode', () => {
    it('should support FIPS mode when enabled', async () => {
      const kmsEdge = getKMSEdge({
        hardwareBacked: false,
        fipsMode: true
      });

      await kmsEdge.initialize();

      expect(kmsEdge.fipsProvider).to.not.be.null;

      // Verify FIPS provider
      const isValid = await kmsEdge.fipsProvider.verify();
      expect(isValid).to.be.true;
    });

    it('should use FIPS-compliant algorithms', async () => {
      const kmsEdge = getKMSEdge({
        hardwareBacked: false,
        fipsMode: true
      });

      await kmsEdge.initialize();
      await kmsEdge.generateKey('fips-test-key', { algorithm: 'AES-256' });

      const encrypted = await kmsEdge.encrypt('fips-test-key', 'test data');
      expect(encrypted).to.have.property('fipsCompliant', true);
    });
  });

  describe('Hardware-Backed Keystore', () => {
    it('should support hardware-backed keystore', async () => {
      const kmsEdge = getKMSEdge({
        hardwareBacked: true,
        fipsMode: false
      });

      await kmsEdge.initialize();

      expect(kmsEdge.hardwareKeystore).to.not.be.null;

      const result = await kmsEdge.generateKey('hw-test-key', { algorithm: 'AES-256' });
      expect(result.hardwareBacked).to.be.true;
    });

    it('should verify hardware keystore integrity', async () => {
      const kmsEdge = getKMSEdge({
        hardwareBacked: true,
        fipsMode: false
      });

      await kmsEdge.initialize();

      const isValid = await kmsEdge.hardwareKeystore.verifyIntegrity();
      expect(isValid).to.be.true;
    });
  });

  describe('Configuration Security', () => {
    it('should not expose keys in status', async () => {
      const kmsEdge = getKMSEdge({
        hardwareBacked: false,
        fipsMode: false
      });

      await kmsEdge.initialize();
      await kmsEdge.generateKey('status-test-key', { algorithm: 'AES-256' });

      const status = kmsEdge.getStatus();

      expect(status).to.not.have.property('keys');
      expect(JSON.stringify(status)).to.not.include('status-test-key');
    });
  });
});

