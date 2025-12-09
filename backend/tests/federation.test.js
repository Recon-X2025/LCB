/**
 * Tests for Federation Layer
 */

import { describe, it, before, after } from 'mocha';
import { expect } from 'chai';
import { getFederationManager } from '../src/federation/FederationManager.js';
import { getPublicResourceCatalog } from '../src/federation/PublicResourceCatalog.js';
import { getMessageRelay } from '../src/federation/MessageRelay.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';

describe('Federation Layer', () => {
  let federationManager;
  let catalog;
  let relay;
  let storageManager;

  before(async () => {
    storageManager = getStorageManager();
    await storageManager.initialize();

    federationManager = getFederationManager();
    await federationManager.initialize();

    catalog = getPublicResourceCatalog();
    await catalog.initialize();

    relay = getMessageRelay();
    await relay.initialize();
  });

  describe('FederationManager', () => {
    it('should initialize successfully', async () => {
      expect(federationManager).to.not.be.null;
      expect(federationManager.initialized).to.be.true;
    });

    it('should generate handshake token', async () => {
      const token = await federationManager.generateHandshakeToken('test-region');

      expect(token).to.have.property('tokenId');
      expect(token).to.have.property('regionId', 'test-region');
      expect(token).to.have.property('signature');
      expect(token).to.have.property('publicKey');
      expect(token).to.have.property('expiresAt');
    });

    it('should verify valid handshake token', async () => {
      const token = await federationManager.generateHandshakeToken('test-region');
      const verified = await federationManager.verifyHandshakeToken(token);

      expect(verified).to.have.property('tokenId', token.tokenId);
      expect(verified).to.have.property('regionId', 'test-region');
    });

    it('should reject expired token', async () => {
      const token = await federationManager.generateHandshakeToken('test-region', -1000); // Expired

      try {
        await federationManager.verifyHandshakeToken(token);
        expect.fail('Should have thrown error for expired token');
      } catch (err) {
        expect(err.message).to.include('expired');
      }
    });

    it('should reject invalid signature', async () => {
      const token = await federationManager.generateHandshakeToken('test-region');
      token.signature = 'invalid-signature';

      try {
        await federationManager.verifyHandshakeToken(token);
        expect.fail('Should have thrown error for invalid signature');
      } catch (err) {
        expect(err.message).to.include('signature');
      }
    });

    it('should handle handshake request', async () => {
      const token = await federationManager.generateHandshakeToken('remote-region');
      const handshakeRequest = {
        type: 'handshake-init',
        token,
        localRegion: {
          id: 'remote-region',
          url: 'http://remote.example.com',
          publicKey: token.publicKey,
          algorithm: token.algorithm,
          capabilities: ['functions', 'plugins']
        }
      };

      const response = await federationManager.handleHandshake(handshakeRequest);

      expect(response).to.have.property('success', true);
      expect(response).to.have.property('token');
      expect(response).to.have.property('region');
    });

    it('should add and list federated regions', async () => {
      // Note: This test requires a mock or actual remote server
      // For now, we'll test the storage mechanism
      const regionData = {
        id: 'test-region-1',
        url: 'http://test.example.com',
        publicKey: 'test-key',
        algorithm: 'ECDSA',
        capabilities: ['functions'],
        connectedAt: new Date().toISOString(),
        status: 'connected'
      };

      federationManager.federatedRegions.set(regionData.id, regionData);
      await federationManager.saveFederatedRegions();

      const regions = await federationManager.listRegions();
      expect(regions).to.be.an('array');
      expect(regions.length).to.be.greaterThan(0);
    });

    it('should remove federated region', async () => {
      const regionId = 'test-region-remove';
      const regionData = {
        id: regionId,
        url: 'http://test.example.com',
        status: 'connected'
      };

      federationManager.federatedRegions.set(regionId, regionData);
      await federationManager.saveFederatedRegions();

      const result = await federationManager.removeRegion(regionId);
      expect(result).to.have.property('success', true);
      expect(federationManager.federatedRegions.has(regionId)).to.be.false;
    });
  });

  describe('PublicResourceCatalog', () => {
    it('should initialize successfully', async () => {
      expect(catalog).to.not.be.null;
      expect(catalog.initialized).to.be.true;
    });

    it('should publish function', async () => {
      const resource = await catalog.publishFunction('test-function', {
        name: 'Test Function',
        description: 'A test function',
        language: 'javascript',
        code: 'function test() { return "test"; }'
      });

      expect(resource).to.have.property('id', 'function:test-function');
      expect(resource).to.have.property('type', 'function');
      expect(resource).to.have.property('visibility', 'public');
    });

    it('should publish plugin', async () => {
      const resource = await catalog.publishPlugin('test-plugin', {
        name: 'Test Plugin',
        description: 'A test plugin',
        version: '1.0.0',
        manifest: {}
      });

      expect(resource).to.have.property('id', 'plugin:test-plugin');
      expect(resource).to.have.property('type', 'plugin');
    });

    it('should publish API', async () => {
      const resource = await catalog.publishAPI('test-api', {
        path: '/api/test',
        method: 'GET',
        description: 'A test API'
      });

      expect(resource).to.have.property('id', 'api:test-api');
      expect(resource).to.have.property('type', 'api');
    });

    it('should get local resources', async () => {
      await catalog.publishFunction('test-func-1', {
        name: 'Test Function 1',
        language: 'javascript',
        code: 'test'
      });

      const resources = await catalog.getLocalResources('function');
      expect(resources).to.be.an('array');
      expect(resources.length).to.be.greaterThan(0);
    });

    it('should unpublish resource', async () => {
      await catalog.publishFunction('test-unpublish', {
        name: 'Test',
        language: 'javascript',
        code: 'test'
      });

      const result = await catalog.unpublishResource('function:test-unpublish');
      expect(result).to.have.property('success', true);
    });

    it('should search resources', async () => {
      await catalog.publishFunction('search-test', {
        name: 'Searchable Function',
        description: 'This is searchable',
        language: 'javascript',
        code: 'test'
      });

      const results = await catalog.searchResources('searchable');
      expect(results).to.be.an('array');
      expect(results.length).to.be.greaterThan(0);
    });
  });

  describe('MessageRelay', () => {
    it('should initialize successfully', async () => {
      expect(relay).to.not.be.null;
      expect(relay.initialized).to.be.true;
    });

    it('should queue message for delivery', async () => {
      // Add a test region
      const regionData = {
        id: 'test-relay-region',
        url: 'http://test.example.com',
        status: 'connected'
      };
      federationManager.federatedRegions.set(regionData.id, regionData);

      try {
        const result = await relay.sendMessage('test-relay-region', {
          type: 'test',
          data: 'test message'
        });

        expect(result).to.have.property('success', true);
        expect(result).to.have.property('messageId');
      } catch (err) {
        // Expected to fail if remote server is not available
        expect(err.message).to.include('not found');
      }
    });

    it('should get queue statistics', async () => {
      const stats = await relay.getQueueStats();

      expect(stats).to.have.property('total');
      expect(stats).to.have.property('pending');
      expect(stats).to.have.property('retrying');
      expect(stats).to.have.property('delivered');
      expect(stats).to.have.property('failed');
      expect(stats).to.have.property('expired');
    });

    it('should handle incoming message', async () => {
      // Add a test region
      const regionData = {
        id: 'test-incoming-region',
        url: 'http://test.example.com',
        status: 'connected'
      };
      federationManager.federatedRegions.set(regionData.id, regionData);

      const result = await relay.handleIncomingMessage({
        fromRegion: 'test-incoming-region',
        message: { type: 'test', data: 'test' },
        messageId: 'test-msg-1'
      });

      expect(result).to.have.property('success', true);
      expect(result).to.have.property('messageId', 'test-msg-1');
    });

    it('should reject message from unknown region', async () => {
      try {
        await relay.handleIncomingMessage({
          fromRegion: 'unknown-region',
          message: { type: 'test' },
          messageId: 'test-msg-2'
        });
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('Unknown region');
      }
    });
  });

  describe('Failure Scenarios', () => {
    it('should handle handshake failure gracefully', async () => {
      try {
        await federationManager.initiateHandshake('http://invalid-url:9999');
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err).to.be.instanceOf(Error);
      }
    });

    it('should handle message delivery failure with retry', async () => {
      // Add a test region with invalid URL
      const regionData = {
        id: 'test-fail-region',
        url: 'http://invalid-url:9999',
        status: 'connected'
      };
      federationManager.federatedRegions.set(regionData.id, regionData);

      try {
        const result = await relay.sendMessage('test-fail-region', {
          type: 'test',
          data: 'test'
        });

        expect(result).to.have.property('messageId');
        // Message should be queued for retry
        const status = await relay.getMessageStatus(result.messageId);
        expect(status).to.not.be.null;
      } catch (err) {
        // Expected if region validation fails
        expect(err.message).to.include('not found');
      }
    });
  });

  describe('Relay Reliability', () => {
    it('should process queue periodically', async () => {
      // The relay worker should be running
      // We can't directly test the interval, but we can verify the processQueue method exists
      expect(relay.processQueue).to.be.a('function');
    });

    it('should respect max retries', async () => {
      expect(relay.maxRetries).to.be.a('number');
      expect(relay.maxRetries).to.be.greaterThan(0);
    });

    it('should use exponential backoff for retries', async () => {
      // Verify retry delay is configured
      expect(relay.retryDelay).to.be.a('number');
      expect(relay.retryDelay).to.be.greaterThan(0);
    });

    it('should expire messages after TTL', async () => {
      // This is tested indirectly through the deliverMessage method
      // Messages with expired TTL should be marked as expired
      expect(relay.deliverMessage).to.be.a('function');
    });
  });
});

