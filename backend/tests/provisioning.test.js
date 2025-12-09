/**
 * Tests for Provisioning Service
 */

import { describe, it, before, after, beforeEach } from 'mocha';
import { expect } from 'chai';
import { ProvisioningService, getProvisioningService } from '../src/provisioning/ProvisioningService.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { getKMSEdge } from '../src/crypto/kms-edge.js';

describe('Provisioning Service', () => {
  let service;
  let storageManager;
  let kmsEdge;

  before(async () => {
    storageManager = getStorageManager();
    await storageManager.initialize();

    kmsEdge = getKMSEdge({
      hardwareBacked: false,
      fipsMode: false
    });
    await kmsEdge.initialize();
  });

  beforeEach(() => {
    service = new ProvisioningService({
      tokenExpiration: 3600000, // 1 hour
      clusterEndpoint: 'http://localhost:3001'
    });
  });

  after(async () => {
    // Cleanup
  });

  describe('Initialization', () => {
    it('should initialize provisioning service', async () => {
      await service.initialize();

      expect(service.initialized).to.be.true;
      expect(service.storageManager).to.not.be.null;
      expect(service.kmsEdge).to.not.be.null;
    });
  });

  describe('Token Generation', () => {
    it('should generate provisioning token', async () => {
      await service.initialize();

      const result = await service.generateToken();

      expect(result).to.have.property('token');
      expect(result).to.have.property('expiresAt');
      expect(result).to.have.property('ttl');
      expect(result.token).to.include('provision-');
    });

    it('should generate token with custom TTL', async () => {
      await service.initialize();

      const result = await service.generateToken({ ttl: 1800000 }); // 30 minutes

      expect(result.ttl).to.equal(1800); // 30 minutes in seconds
    });

    it('should generate token with label', async () => {
      await service.initialize();

      const result = await service.generateToken({ label: 'test-node' });

      const tokenData = service.tokens.get(result.token);
      expect(tokenData.label).to.equal('test-node');
    });

    it('should generate QR code', async () => {
      await service.initialize();

      const result = await service.generateToken();

      expect(result.qrCode).to.not.be.null;
      expect(result.qrCode).to.include('data:image/png;base64,');
    });

    it('should enforce max tokens limit', async () => {
      const limitedService = new ProvisioningService({
        maxTokens: 5
      });
      await limitedService.initialize();

      // Generate more than max tokens
      for (let i = 0; i < 10; i++) {
        await limitedService.generateToken();
      }

      // Should not exceed max
      expect(limitedService.tokens.size).to.be.at.most(5);
    });
  });

  describe('Token Acceptance', () => {
    it('should accept valid token', async () => {
      await service.initialize();

      const { token } = await service.generateToken();
      const result = await service.acceptToken(token, {
        nodeId: 'test-node-1',
        ip: '192.168.1.100'
      });

      expect(result.success).to.be.true;
      expect(result.credentials).to.have.property('nodeId', 'test-node-1');
      expect(result.credentials).to.have.property('joinKey');
      expect(result.credentials).to.have.property('clusterEndpoint');
    });

    it('should auto-generate node ID if not provided', async () => {
      await service.initialize();

      const { token } = await service.generateToken();
      const result = await service.acceptToken(token);

      expect(result.nodeId).to.be.a('string');
      expect(result.nodeId).to.include('node-');
    });

    it('should reject expired token', async () => {
      await service.initialize();

      const { token } = await service.generateToken({ ttl: 1000 }); // 1 second

      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 1100));

      try {
        await service.acceptToken(token);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('expired');
      }
    });

    it('should reject invalid token', async () => {
      await service.initialize();

      try {
        await service.acceptToken('invalid-token');
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('Invalid');
      }
    });

    it('should enforce max uses', async () => {
      await service.initialize();

      const { token } = await service.generateToken({ maxUses: 1 });

      // First use should succeed
      await service.acceptToken(token);

      // Second use should fail
      try {
        await service.acceptToken(token);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('maximum uses');
      }
    });

    it('should enforce IP restrictions', async () => {
      await service.initialize();

      const { token } = await service.generateToken({
        allowedIPs: ['192.168.1.100']
      });

      // Allowed IP should work
      await service.acceptToken(token, { ip: '192.168.1.100' });

      // Generate new token for IP test
      const { token: token2 } = await service.generateToken({
        allowedIPs: ['192.168.1.100']
      });

      // Disallowed IP should fail
      try {
        await service.acceptToken(token2, { ip: '192.168.1.200' });
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('not allowed');
      }
    });
  });

  describe('Trust Bootstrap', () => {
    it('should generate cluster credentials', async () => {
      await service.initialize();

      const { token } = await service.generateToken();
      const result = await service.acceptToken(token, {
        nodeId: 'test-node-1'
      });

      expect(result.credentials).to.have.property('nodeId', 'test-node-1');
      expect(result.credentials).to.have.property('joinKey');
      expect(result.credentials).to.have.property('joinKeyId');
      expect(result.credentials).to.have.property('certificate');
    });

    it('should store credentials', async () => {
      await service.initialize();

      const { token } = await service.generateToken();
      const result = await service.acceptToken(token, {
        nodeId: 'test-node-1'
      });

      const stored = await storageManager.get(`provisioning:node:${result.nodeId}`);
      expect(stored).to.not.be.null;
      expect(stored.credentials.nodeId).to.equal('test-node-1');
    });

    it('should generate certificate', async () => {
      await service.initialize();

      const { token } = await service.generateToken();
      const result = await service.acceptToken(token, {
        nodeId: 'test-node-1'
      });

      expect(result.credentials.certificate).to.have.property('nodeId', 'test-node-1');
      expect(result.credentials.certificate).to.have.property('issuedAt');
      expect(result.credentials.certificate).to.have.property('fingerprint');
    });
  });

  describe('Token Management', () => {
    it('should revoke token', async () => {
      await service.initialize();

      const { token } = await service.generateToken();
      
      await service.revokeToken(token);

      const tokenData = service.tokens.get(token);
      expect(tokenData.active).to.be.false;

      // Should reject revoked token
      try {
        await service.acceptToken(token);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('revoked');
      }
    });

    it('should list tokens', async () => {
      await service.initialize();

      await service.generateToken({ label: 'token-1' });
      await service.generateToken({ label: 'token-2' });

      const tokens = await service.listTokens();

      expect(tokens.length).to.be.at.least(2);
      expect(tokens.some(t => t.label === 'token-1')).to.be.true;
    });

    it('should get token info', async () => {
      await service.initialize();

      const { token } = await service.generateToken({ label: 'test-token' });
      const info = await service.getTokenInfo(token);

      expect(info).to.have.property('token');
      expect(info).to.have.property('label', 'test-token');
      expect(info).to.have.property('active', true);
    });
  });

  describe('End-to-End Provisioning', () => {
    it('should complete full provisioning workflow', async function() {
      this.timeout(10000);

      await service.initialize();

      // Step 1: Generate token
      const { token, qrCode } = await service.generateToken({
        ttl: 3600000, // 1 hour
        label: 'e2e-test',
        maxUses: 1
      });

      expect(token).to.be.a('string');
      expect(qrCode).to.not.be.null;

      // Step 2: Verify token exists
      const tokenData = service.tokens.get(token);
      expect(tokenData).to.not.be.null;
      expect(tokenData.active).to.be.true;
      expect(tokenData.maxUses).to.equal(1);

      // Step 3: Accept token and join cluster
      const nodeInfo = {
        nodeId: 'e2e-node-1',
        ip: '192.168.1.100'
      };

      const result = await service.acceptToken(token, nodeInfo);

      expect(result.success).to.be.true;
      expect(result.nodeId).to.equal('e2e-node-1');
      expect(result.credentials).to.have.property('nodeId', 'e2e-node-1');
      expect(result.credentials).to.have.property('joinKey');
      expect(result.credentials).to.have.property('joinKeyId');
      expect(result.credentials).to.have.property('clusterEndpoint');
      expect(result.credentials).to.have.property('certificate');

      // Step 4: Verify credentials stored
      const stored = await storageManager.get(`provisioning:node:${result.nodeId}`);
      expect(stored).to.not.be.null;
      expect(stored.credentials.nodeId).to.equal('e2e-node-1');

      // Step 5: Verify token marked as used
      const updatedTokenData = service.tokens.get(token);
      expect(updatedTokenData.usedCount).to.equal(1);
      expect(updatedTokenData.usedBy.length).to.equal(1);
      expect(updatedTokenData.usedBy[0].nodeId).to.equal('e2e-node-1');

      // Step 6: Verify token cannot be reused
      try {
        await service.acceptToken(token);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('maximum uses');
      }

      // Step 7: Verify node can join cluster with credentials
      // (In production, would use credentials to join cluster)
      expect(result.credentials.joinKey).to.be.a('string');
      expect(result.credentials.joinKey.length).to.be.greaterThan(0);
    });

    it('should handle QR code payload', async () => {
      await service.initialize();

      const { token, qrCode } = await service.generateToken();

      expect(qrCode).to.include('data:image/png;base64,');

      // QR code should contain token information
      // (In production, would decode QR code and verify payload)
    });
  });

  describe('Token Cleanup', () => {
    it('should cleanup expired tokens', async function() {
      this.timeout(5000);

      await service.initialize();

      // Generate token with short TTL
      const { token } = await service.generateToken({ ttl: 1000 }); // 1 second

      expect(service.tokens.has(token)).to.be.true;

      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 1100));

      // Trigger cleanup
      await service.cleanupExpiredTokens();

      // Token should be removed
      expect(service.tokens.has(token)).to.be.false;
    });
  });
});

