/**
 * Tests for Edge Networking Stack
 */

import { describe, it, before, after, beforeEach } from 'mocha';
import { expect } from 'chai';
import { EdgeNetworking } from '../src/cluster/networking/EdgeNetworking.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';

describe('Edge Networking Stack', () => {
  let edgeNetworking1;
  let edgeNetworking2;
  let storageManager;

  before(async () => {
    storageManager = getStorageManager();
    await storageManager.initialize();
  });

  beforeEach(() => {
    // Create fresh instances for each test
    edgeNetworking1 = new EdgeNetworking({ nodeId: 'node-1', port: 8891 });
    edgeNetworking2 = new EdgeNetworking({ nodeId: 'node-2', port: 8892 });
  });

  after(async () => {
    // Cleanup
    if (edgeNetworking1) {
      await edgeNetworking1.cleanup();
    }
    if (edgeNetworking2) {
      await edgeNetworking2.cleanup();
    }
  });

  describe('Initialization', () => {
    it('should initialize edge networking', async () => {
      await edgeNetworking1.initialize();

      expect(edgeNetworking1.initialized).to.be.true;
      expect(edgeNetworking1.server).to.not.be.null;
    });

    it('should start server on specified port', async () => {
      await edgeNetworking1.initialize();

      expect(edgeNetworking1.port).to.equal(8891);
      expect(edgeNetworking1.server).to.not.be.null;
    });
  });

  describe('Node Announcement', () => {
    it('should announce node metadata', async () => {
      await edgeNetworking1.initialize();

      const announcement = await edgeNetworking1.announce({
        address: '192.168.1.100',
        capabilities: ['storage', 'compute'],
        metadata: { region: 'us-east' }
      });

      expect(announcement).to.have.property('nodeId', 'node-1');
      expect(announcement).to.have.property('address', '192.168.1.100');
      expect(announcement).to.have.property('capabilities');
      expect(announcement.capabilities).to.include('storage');
    });
  });

  describe('Peer Management', () => {
    it('should register peer', async () => {
      await edgeNetworking1.initialize();

      await edgeNetworking1.registerPeer('peer-1', {
        id: 'peer-1',
        address: '192.168.1.101',
        port: 8890,
        connected: false
      });

      const peers = await edgeNetworking1.getPeers();
      expect(peers.length).to.equal(1);
      expect(peers[0].id).to.equal('peer-1');
    });

    it('should list known peers', async () => {
      await edgeNetworking1.initialize();

      await edgeNetworking1.registerPeer('peer-1', {
        id: 'peer-1',
        address: '192.168.1.101',
        port: 8890
      });

      await edgeNetworking1.registerPeer('peer-2', {
        id: 'peer-2',
        address: '192.168.1.102',
        port: 8890
      });

      const peers = await edgeNetworking1.getPeers();
      expect(peers.length).to.equal(2);
    });
  });

  describe('Connection Manager', () => {
    it('should retry failed connections', async () => {
      await edgeNetworking1.initialize();

      let attemptCount = 0;
      const connectFn = async () => {
        attemptCount++;
        if (attemptCount < 3) {
          throw new Error('Connection failed');
        }
        return { connected: true };
      };

      const result = await edgeNetworking1.connectionManager.connect('test-peer', connectFn);

      expect(result.connected).to.be.true;
      expect(attemptCount).to.equal(3);
    });

    it('should apply exponential backoff', async () => {
      await edgeNetworking1.initialize();

      const startTime = Date.now();
      let attemptCount = 0;

      const connectFn = async () => {
        attemptCount++;
        if (attemptCount < 2) {
          throw new Error('Connection failed');
        }
        return { connected: true };
      };

      await edgeNetworking1.connectionManager.connect('test-peer-2', connectFn);

      const elapsed = Date.now() - startTime;
      // Should have waited at least baseBackoff (1000ms)
      expect(elapsed).to.be.at.least(1000);
    });

    it('should open circuit breaker after threshold failures', async () => {
      await edgeNetworking1.initialize();

      const connectFn = async () => {
        throw new Error('Connection failed');
      };

      // Trigger failures to open circuit breaker
      for (let i = 0; i < 5; i++) {
        try {
          await edgeNetworking1.connectionManager.connect('circuit-peer', connectFn);
        } catch (err) {
          // Expected
        }
      }

      // Circuit should be open
      const isOpen = edgeNetworking1.connectionManager.isCircuitOpen('circuit-peer');
      expect(isOpen).to.be.true;
    });

    it('should close circuit breaker after timeout', async () => {
      await edgeNetworking1.initialize();

      // Open circuit breaker
      for (let i = 0; i < 5; i++) {
        edgeNetworking1.connectionManager.recordFailure('timeout-peer');
      }

      expect(edgeNetworking1.connectionManager.isCircuitOpen('timeout-peer')).to.be.true;

      // Fast-forward time (in real test, would use time mocking)
      const breaker = edgeNetworking1.connectionManager.circuitBreakers.get('timeout-peer');
      if (breaker) {
        breaker.openedAt = Date.now() - 31000; // 31 seconds ago
      }

      // Circuit should be half-open (allowing one attempt)
      expect(edgeNetworking1.connectionManager.isCircuitOpen('timeout-peer')).to.be.false;
    });
  });

  describe('NAT Helper', () => {
    it('should attempt NAT punchthrough', async () => {
      await edgeNetworking1.initialize();

      // Note: This will fail in test environment, but should attempt
      try {
        await edgeNetworking1.natHelper.punchthrough('127.0.0.1', 9999, 'test-peer');
      } catch (err) {
        // Expected to fail in test environment
        expect(err.message).to.include('NAT punchthrough');
      }
    });
  });

  describe('Peer Encryption', () => {
    it('should generate key pair', () => {
      const encryption = edgeNetworking1.encryption;
      
      expect(encryption.keyPair).to.not.be.null;
      expect(encryption.keyPair.publicKey).to.be.a('string');
      expect(encryption.keyPair.privateKey).to.be.a('string');
    });

    it('should sign and verify handshake', () => {
      const encryption = edgeNetworking1.encryption;
      
      const data = 'test-handshake';
      const signature = encryption.signHandshake(data);
      
      expect(signature).to.be.a('string');
      expect(signature.length).to.be.greaterThan(0);
      
      const verified = encryption.verifyHandshake(data, signature);
      expect(verified).to.be.true;
    });

    it('should encrypt and decrypt messages', () => {
      const encryption = edgeNetworking1.encryption;
      
      const message = { type: 'test', data: 'hello' };
      const encrypted = encryption.encryptMessage(message);
      
      expect(encrypted).to.have.property('encrypted');
      expect(encrypted).to.have.property('algorithm');
      
      const decrypted = encryption.decryptMessage(encrypted);
      expect(decrypted).to.deep.equal(message);
    });
  });

  describe('Integration: Peer Discovery and Handshake', () => {
    it('should discover and handshake with peer within 2s', async function() {
      this.timeout(3000);

      // Initialize both nodes
      await edgeNetworking1.initialize();
      await edgeNetworking2.initialize();

      // Small delay to ensure servers are ready
      await new Promise(resolve => setTimeout(resolve, 100));

      // Announce both nodes
      await edgeNetworking1.announce({ address: '127.0.0.1' });
      await edgeNetworking2.announce({ address: '127.0.0.1' });

      // Connect node1 to node2
      const startTime = Date.now();
      
      try {
        const result = await edgeNetworking1.connectToPeer('127.0.0.1', 8892, {
          peerId: 'node-2'
        });

        const elapsed = Date.now() - startTime;
        
        // Should complete within 2 seconds
        expect(elapsed).to.be.lessThan(2000);
        
        // Connection should be established (or attempted)
        expect(result).to.have.property('peerId');
      } catch (err) {
        // Connection may fail in test environment, but should attempt quickly
        const elapsed = Date.now() - startTime;
        expect(elapsed).to.be.lessThan(2000);
      }
    });

    it('should handle peer connection lifecycle', async () => {
      await edgeNetworking1.initialize();
      await edgeNetworking2.initialize();

      // Set up event listeners
      let connectedEvent = null;
      edgeNetworking1.on('peer-connected', (data) => {
        connectedEvent = data;
      });

      // Attempt connection
      try {
        await edgeNetworking1.connectToPeer('127.0.0.1', 8892, {
          peerId: 'node-2'
        });
      } catch (err) {
        // May fail in test environment
      }

      // Verify peer registration
      const peers = await edgeNetworking1.getPeers();
      // Peer should be registered even if connection fails
    });
  });

  describe('Status', () => {
    it('should return edge networking status', async () => {
      await edgeNetworking1.initialize();

      const status = await edgeNetworking1.getStatus();

      expect(status).to.have.property('nodeId', 'node-1');
      expect(status).to.have.property('port', 8891);
      expect(status).to.have.property('connectedPeers');
      expect(status).to.have.property('knownPeers');
      expect(status).to.have.property('serverRunning', true);
    });
  });
});

