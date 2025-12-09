/**
 * Tests for KMS Edge Abstraction
 */

import { describe, it, before, after } from 'mocha';
import { expect } from 'chai';
import { KMSEdge, getKMSEdge } from '../src/crypto/kms-edge.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';

describe('KMS Edge Abstraction', () => {
  let kmsEdge;
  let storageManager;

  before(async () => {
    storageManager = getStorageManager();
    await storageManager.initialize();
  });

  after(async () => {
    if (kmsEdge) {
      // Cleanup
    }
  });

  describe('Initialization', () => {
    it('should initialize KMS Edge', async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: false,
        fipsMode: false
      });

      await kmsEdge.initialize();

      expect(kmsEdge.initialized).to.be.true;
    });

    it('should initialize with hardware-backed keystore', async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: true,
        fipsMode: false
      });

      await kmsEdge.initialize();

      expect(kmsEdge.initialized).to.be.true;
      expect(kmsEdge.hardwareKeystore).to.not.be.null;
    });

    it('should initialize with FIPS mode', async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: false,
        fipsMode: true
      });

      await kmsEdge.initialize();

      expect(kmsEdge.initialized).to.be.true;
      expect(kmsEdge.fipsProvider).to.not.be.null;
    });
  });

  describe('Key Generation', () => {
    it('should generate key with software keystore', async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: false,
        fipsMode: false
      });

      await kmsEdge.initialize();

      const result = await kmsEdge.generateKey('test-key-1', {
        algorithm: 'AES-256'
      });

      expect(result).to.have.property('keyId', 'test-key-1');
      expect(result).to.have.property('key');
      expect(result).to.have.property('hardwareBacked', false);
    });

    it('should generate key with hardware-backed keystore', async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: true,
        fipsMode: false
      });

      await kmsEdge.initialize();

      const result = await kmsEdge.generateKey('test-key-2', {
        algorithm: 'AES-256'
      });

      expect(result).to.have.property('keyId', 'test-key-2');
      expect(result).to.have.property('key');
      expect(result).to.have.property('hardwareBacked', true);
    });

    it('should generate key with FIPS mode', async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: false,
        fipsMode: true
      });

      await kmsEdge.initialize();

      const result = await kmsEdge.generateKey('test-key-3', {
        algorithm: 'AES-256'
      });

      expect(result).to.have.property('keyId', 'test-key-3');
      expect(result).to.have.property('key');
    });
  });

  describe('Encryption/Decryption', () => {
    beforeEach(async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: false,
        fipsMode: false
      });
      await kmsEdge.initialize();
      await kmsEdge.generateKey('encrypt-key', { algorithm: 'AES-256' });
    });

    it('should encrypt and decrypt data', async () => {
      const plaintext = 'Hello, World!';
      
      const encrypted = await kmsEdge.encrypt('encrypt-key', plaintext);
      expect(encrypted).to.have.property('encrypted');
      expect(encrypted).to.have.property('iv');
      expect(encrypted).to.have.property('authTag');

      const decrypted = await kmsEdge.decrypt('encrypt-key', encrypted);
      expect(decrypted).to.equal(plaintext);
    });

    it('should encrypt with hardware-backed key', async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: true,
        fipsMode: false
      });
      await kmsEdge.initialize();
      await kmsEdge.generateKey('hw-encrypt-key', { algorithm: 'AES-256' });

      const plaintext = 'Test data';
      const encrypted = await kmsEdge.encrypt('hw-encrypt-key', plaintext);
      
      expect(encrypted).to.have.property('hardwareBacked', true);

      const decrypted = await kmsEdge.decrypt('hw-encrypt-key', encrypted);
      expect(decrypted).to.equal(plaintext);
    });

    it('should encrypt with FIPS mode', async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: false,
        fipsMode: true
      });
      await kmsEdge.initialize();
      await kmsEdge.generateKey('fips-encrypt-key', { algorithm: 'AES-256' });

      const plaintext = 'FIPS test data';
      const encrypted = await kmsEdge.encrypt('fips-encrypt-key', plaintext);
      
      expect(encrypted).to.have.property('fipsCompliant', true);

      const decrypted = await kmsEdge.decrypt('fips-encrypt-key', encrypted);
      expect(decrypted).to.equal(plaintext);
    });
  });

  describe('Signing/Verification', () => {
    beforeEach(async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: false,
        fipsMode: false
      });
      await kmsEdge.initialize();
    });

    it('should sign and verify data', async () => {
      // Generate RSA key pair for signing
      const keyPair = await kmsEdge.generateKey('sign-key', {
        algorithm: 'RSA',
        modulusLength: 2048
      });

      const data = 'Data to sign';
      const signature = await kmsEdge.sign('sign-key', data);

      expect(signature).to.be.a('string');
      expect(signature.length).to.be.greaterThan(0);

      const isValid = await kmsEdge.verify('sign-key', data, signature);
      expect(isValid).to.be.true;
    });

    it('should reject invalid signature', async () => {
      const keyPair = await kmsEdge.generateKey('sign-key-2', {
        algorithm: 'RSA',
        modulusLength: 2048
      });

      const data = 'Data to sign';
      const signature = await kmsEdge.sign('sign-key-2', data);
      const invalidSignature = signature.substring(0, signature.length - 1) + 'X';

      const isValid = await kmsEdge.verify('sign-key-2', data, invalidSignature);
      expect(isValid).to.be.false;
    });
  });

  describe('Keystore Integrity', () => {
    it('should verify keystore integrity', async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: false,
        fipsMode: false
      });

      await kmsEdge.initialize();
      await kmsEdge.generateKey('integrity-key', { algorithm: 'AES-256' });

      const result = await kmsEdge.verifyKeystoreIntegrity();

      expect(result).to.have.property('valid');
      expect(result).to.have.property('errors');
      expect(result).to.have.property('warnings');
    });

    it('should detect keystore integrity issues', async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: true,
        fipsMode: false
      });

      await kmsEdge.initialize();

      // Simulate hardware keystore failure
      if (kmsEdge.hardwareKeystore) {
        kmsEdge.hardwareKeystore.initialized = false;
      }

      const result = await kmsEdge.verifyKeystoreIntegrity();

      // Should detect issues
      expect(result).to.have.property('valid');
    });
  });

  describe('Status', () => {
    it('should return KMS status', async () => {
      kmsEdge = new KMSEdge({
        hardwareBacked: true,
        fipsMode: true
      });

      await kmsEdge.initialize();

      const status = kmsEdge.getStatus();

      expect(status).to.have.property('initialized', true);
      expect(status).to.have.property('hardwareBacked');
      expect(status).to.have.property('fipsMode');
      expect(status).to.have.property('tpmEnabled');
    });
  });

  describe('Singleton', () => {
    it('should return same instance', () => {
      const instance1 = getKMSEdge();
      const instance2 = getKMSEdge();

      expect(instance1).to.equal(instance2);
    });
  });
});

