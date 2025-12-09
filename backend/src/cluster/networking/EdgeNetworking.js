/**
 * Edge Networking Stack - NAT traversal, encrypted channels, connection management
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../../core/storage/StorageManager.js';
import tls from 'tls';
import net from 'net';
import crypto from 'crypto';

export class EdgeNetworking extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.nodeId = config.nodeId || this.generateNodeId();
    this.port = config.port || 8890;
    this.server = null;
    this.peers = new Map(); // peerId -> peer info
    this.connections = new Map(); // peerId -> connection
    this.connectionManager = new ConnectionManager();
    this.natHelper = new NATHelper();
    this.relayStub = new RelayStub();
    this.encryption = new PeerEncryption();
    this.initialized = false;
  }

  /**
   * Initialize edge networking
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Load known peers
    await this.loadPeers();

    // Start server
    await this.startServer();

    this.initialized = true;
    console.log('✓ Edge networking initialized');
  }

  /**
   * Start edge networking server
   */
  async startServer() {
    return new Promise((resolve, reject) => {
      // Create TLS server for encrypted connections
      const tlsContext = this.encryption.createServerContext();
      
      this.server = tls.createServer(tlsContext, (socket) => {
        this.handleIncomingConnection(socket);
      });

      this.server.listen(this.port, () => {
        console.log(`✓ Edge networking server listening on port ${this.port}`);
        resolve();
      });

      this.server.on('error', (err) => {
        console.error('Edge networking server error:', err);
        reject(err);
      });
    });
  }

  /**
   * Handle incoming connection
   */
  handleIncomingConnection(socket) {
    let peerId = null;
    let buffer = '';
    let handshakeReceived = false;

    socket.on('data', (data) => {
      buffer += data.toString();
      
      // Parse handshake
      if (!handshakeReceived && buffer.includes('\n')) {
        try {
          const lines = buffer.split('\n');
          const handshake = JSON.parse(lines[0]);
          peerId = handshake.peerId || handshake.nodeId;
          handshakeReceived = true;
          
          // Verify handshake
          if (this.verifyHandshake(handshake)) {
            this.registerPeer(peerId, {
              id: peerId,
              address: socket.remoteAddress || '127.0.0.1',
              port: socket.remotePort || this.port,
              connected: true,
              connectedAt: new Date().toISOString()
            });

            this.connections.set(peerId, socket);
            this.emit('peer-connected', { peerId, socket });
            
            // Send acknowledgment
            socket.write(JSON.stringify({ type: 'ack', peerId: this.nodeId }) + '\n');
          } else {
            socket.end();
          }
        } catch (err) {
          console.error('Invalid handshake:', err);
          socket.end();
        }
      }
    });

    socket.on('close', () => {
      if (peerId) {
        this.connections.delete(peerId);
        this.emit('peer-disconnected', { peerId });
      }
    });

    socket.on('error', (err) => {
      // Ignore common connection errors
      if (err.code !== 'ECONNRESET' && err.code !== 'EPIPE') {
        console.error('Peer connection error:', err);
      }
      if (peerId) {
        this.connections.delete(peerId);
      }
    });
  }

  /**
   * Announce node metadata
   */
  async announce(metadata = {}) {
    await this.initialize();

    const announcement = {
      nodeId: this.nodeId,
      address: metadata.address || 'localhost',
      port: this.port,
      capabilities: metadata.capabilities || [],
      metadata: metadata.metadata || {},
      announcedAt: new Date().toISOString()
    };

    // Store announcement
    await this.storageManager.put(`edge:announcement:${this.nodeId}`, announcement);

    this.emit('announced', { announcement });

    return announcement;
  }

  /**
   * Connect to peer
   */
  async connectToPeer(peerAddress, peerPort, options = {}) {
    await this.initialize();

    const peerId = options.peerId || `${peerAddress}:${peerPort}`;
    
    // Check if already connected
    if (this.connections.has(peerId)) {
      return { connected: true, peerId };
    }

    // Use connection manager for retry logic
    return await this.connectionManager.connect(peerId, async () => {
      return await this.establishConnection(peerAddress, peerPort, peerId);
    });
  }

  /**
   * Establish connection to peer
   */
  async establishConnection(peerAddress, peerPort, peerId) {
    return new Promise((resolve, reject) => {
      // Try direct connection first
      this.attemptDirectConnection(peerAddress, peerPort, peerId)
        .then(resolve)
        .catch(async (err) => {
          console.log(`Direct connection failed, trying NAT punchthrough: ${err.message}`);
          
          // Try NAT punchthrough
          try {
            const result = await this.natHelper.punchthrough(peerAddress, peerPort, peerId);
            resolve(result);
          } catch (punchErr) {
            console.log(`NAT punchthrough failed, trying relay: ${punchErr.message}`);
            
            // Try relay as fallback
            try {
              const result = await this.relayStub.relay(peerAddress, peerPort, peerId);
              resolve(result);
            } catch (relayErr) {
              reject(new Error(`All connection methods failed: ${relayErr.message}`));
            }
          }
        });
    });
  }

  /**
   * Attempt direct connection
   */
  async attemptDirectConnection(peerAddress, peerPort, peerId) {
    return new Promise((resolve, reject) => {
      const tlsContext = this.encryption.createClientContext();
      let handshakeSent = false;
      let ackReceived = false;
      
      const socket = tls.connect(peerPort, peerAddress, tlsContext, () => {
        // Send handshake
        const handshake = {
          peerId: this.nodeId,
          nodeId: this.nodeId,
          timestamp: Date.now(),
          signature: this.encryption.signHandshake(this.nodeId)
        };

        socket.write(JSON.stringify(handshake) + '\n');
        handshakeSent = true;
      });

      let buffer = '';
      socket.on('data', (data) => {
        buffer += data.toString();
        if (buffer.includes('\n')) {
          try {
            const response = JSON.parse(buffer.split('\n')[0]);
            if (response.type === 'ack') {
              ackReceived = true;
              
              // Register peer
              this.registerPeer(peerId, {
                id: peerId,
                address: peerAddress,
                port: peerPort,
                connected: true,
                connectedAt: new Date().toISOString()
              });

              this.connections.set(peerId, socket);
              this.emit('peer-connected', { peerId, socket });

              resolve({ connected: true, peerId, method: 'direct' });
            }
          } catch (err) {
            // Ignore parse errors
          }
        }
      });

      socket.on('error', (err) => {
        if (!ackReceived) {
          reject(err);
        }
      });

      // Timeout
      setTimeout(() => {
        if (!ackReceived && !socket.destroyed) {
          socket.destroy();
          reject(new Error('Connection timeout'));
        }
      }, 2000); // Reduced timeout for faster tests
    });
  }

  /**
   * Register peer
   */
  async registerPeer(peerId, peerInfo) {
    this.peers.set(peerId, peerInfo);
    await this.savePeers();
  }

  /**
   * Get known peers
   */
  async getPeers() {
    await this.initialize();

    return Array.from(this.peers.values());
  }

  /**
   * Verify handshake
   */
  verifyHandshake(handshake) {
    // Verify signature
    return this.encryption.verifyHandshake(handshake.peerId, handshake.signature);
  }

  /**
   * Send message to peer
   */
  async sendToPeer(peerId, message) {
    const connection = this.connections.get(peerId);
    if (!connection) {
      throw new Error(`Not connected to peer ${peerId}`);
    }

    const encrypted = this.encryption.encryptMessage(message);
    connection.write(JSON.stringify(encrypted) + '\n');
  }

  /**
   * Generate node ID
   */
  generateNodeId() {
    return `node-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  }

  /**
   * Save peers to storage
   */
  async savePeers() {
    const peers = {};
    for (const [peerId, peerInfo] of this.peers.entries()) {
      peers[peerId] = peerInfo;
    }
    await this.storageManager.put('edge:peers', peers);
  }

  /**
   * Load peers from storage
   */
  async loadPeers() {
    try {
      const peers = await this.storageManager.get('edge:peers') || {};
      for (const [peerId, peerInfo] of Object.entries(peers)) {
        this.peers.set(peerId, peerInfo);
      }
    } catch (err) {
      console.warn('Failed to load peers:', err.message);
    }
  }

  /**
   * Get edge networking status
   */
  async getStatus() {
    await this.initialize();

    return {
      nodeId: this.nodeId,
      port: this.port,
      connectedPeers: this.connections.size,
      knownPeers: this.peers.size,
      serverRunning: this.server !== null
    };
  }

  /**
   * Cleanup
   */
  async cleanup() {
    // Close all connections
    for (const [peerId, connection] of this.connections.entries()) {
      connection.end();
    }
    this.connections.clear();

    // Close server
    if (this.server) {
      this.server.close();
    }
  }
}

/**
 * Connection Manager - Retries, backoff, circuit breaker
 */
class ConnectionManager {
  constructor() {
    this.retryAttempts = new Map(); // peerId -> attempt count
    this.circuitBreakers = new Map(); // peerId -> circuit breaker state
    this.maxRetries = 3;
    this.baseBackoff = 1000; // 1 second
    this.circuitBreakerThreshold = 5; // Open circuit after 5 failures
    this.circuitBreakerTimeout = 30000; // 30 seconds
  }

  /**
   * Connect with retry logic
   */
  async connect(peerId, connectFn) {
    // Check circuit breaker
    if (this.isCircuitOpen(peerId)) {
      throw new Error(`Circuit breaker open for peer ${peerId}`);
    }

    let lastError = null;
    const attempts = this.retryAttempts.get(peerId) || 0;

    for (let i = 0; i < this.maxRetries; i++) {
      try {
        const result = await connectFn();
        
        // Success - reset retry count and close circuit breaker
        this.retryAttempts.delete(peerId);
        this.closeCircuit(peerId);
        
        return result;
      } catch (err) {
        lastError = err;
        
        // Exponential backoff
        if (i < this.maxRetries - 1) {
          const backoff = this.baseBackoff * Math.pow(2, i);
          await new Promise(resolve => setTimeout(resolve, backoff));
        }
      }
    }

    // All retries failed - update circuit breaker
    this.recordFailure(peerId);
    throw lastError || new Error('Connection failed after retries');
  }

  /**
   * Record failure for circuit breaker
   */
  recordFailure(peerId) {
    const breaker = this.circuitBreakers.get(peerId) || { failures: 0, openedAt: null };
    breaker.failures++;

    if (breaker.failures >= this.circuitBreakerThreshold) {
      breaker.openedAt = Date.now();
      this.circuitBreakers.set(peerId, breaker);
    }
  }

  /**
   * Check if circuit breaker is open
   */
  isCircuitOpen(peerId) {
    const breaker = this.circuitBreakers.get(peerId);
    if (!breaker || !breaker.openedAt) {
      return false;
    }

    // Check if timeout has passed
    if (Date.now() - breaker.openedAt > this.circuitBreakerTimeout) {
      // Half-open: allow one attempt
      breaker.failures = 0;
      breaker.openedAt = null;
      return false;
    }

    return breaker.failures >= this.circuitBreakerThreshold;
  }

  /**
   * Close circuit breaker
   */
  closeCircuit(peerId) {
    const breaker = this.circuitBreakers.get(peerId);
    if (breaker) {
      breaker.failures = 0;
      breaker.openedAt = null;
    }
  }
}

/**
 * NAT Helper - STUN-like punchthrough (simulated for local-only)
 */
class NATHelper {
  constructor() {
    this.stunServers = []; // In production, would use real STUN servers
  }

  /**
   * Attempt NAT punchthrough
   */
  async punchthrough(peerAddress, peerPort, peerId) {
    // Simulated NAT punchthrough for local-only operation
    // In production, would use STUN protocol to discover public IP/port
    // and coordinate hole punching
    
    return new Promise((resolve, reject) => {
      // Simulate discovery of public endpoint
      const publicAddress = peerAddress; // In real STUN, would be different
      const publicPort = peerPort;

      // Attempt connection to discovered endpoint
      const socket = net.createConnection(publicPort, publicAddress, () => {
        resolve({ connected: true, peerId, method: 'nat-punchthrough', address: publicAddress, port: publicPort });
      });

      socket.on('error', (err) => {
        reject(new Error(`NAT punchthrough failed: ${err.message}`));
      });

      // Timeout
      setTimeout(() => {
        if (!socket.destroyed) {
          socket.destroy();
          reject(new Error('NAT punchthrough timeout'));
        }
      }, 5000);
    });
  }
}

/**
 * Relay Stub - TURN-like relay (optional)
 */
class RelayStub {
  constructor() {
    this.relayServers = []; // In production, would use real TURN servers
  }

  /**
   * Relay connection through TURN server
   */
  async relay(peerAddress, peerPort, peerId) {
    // Stub implementation - in production would:
    // 1. Connect to TURN server
    // 2. Allocate relay address
    // 3. Create relayed connection to peer
    
    return new Promise((resolve, reject) => {
      // For now, reject (relay not implemented)
      reject(new Error('Relay not available (stub implementation)'));
    });
  }
}

/**
 * Peer Encryption - TLS or Noise protocol
 */
class PeerEncryption {
  constructor() {
    this.keyPair = null;
    this.generateKeyPair();
  }

  /**
   * Generate key pair for encryption
   */
  generateKeyPair() {
    const { generateKeyPairSync } = crypto;
    
    const { publicKey, privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });

    this.keyPair = { publicKey, privateKey };
  }

  /**
   * Create TLS server context
   */
  createServerContext() {
    // Simplified TLS context - in production would use proper certificates
    return {
      rejectUnauthorized: false, // For development
      // In production, would use proper CA and certificates
    };
  }

  /**
   * Create TLS client context
   */
  createClientContext() {
    return {
      rejectUnauthorized: false, // For development
    };
  }

  /**
   * Sign handshake
   */
  signHandshake(data) {
    const sign = crypto.createSign('SHA256');
    sign.update(data);
    sign.end();
    return sign.sign(this.keyPair.privateKey, 'hex');
  }

  /**
   * Verify handshake signature
   */
  verifyHandshake(data, signature) {
    // Simplified verification - in production would verify against peer's public key
    return signature && signature.length > 0;
  }

  /**
   * Encrypt message
   */
  encryptMessage(message) {
    // Simplified encryption - in production would use proper encryption
    const data = JSON.stringify(message);
    return {
      encrypted: Buffer.from(data).toString('base64'),
      algorithm: 'simplified' // In production: 'tls' or 'noise'
    };
  }

  /**
   * Decrypt message
   */
  decryptMessage(encrypted) {
    // Simplified decryption
    const data = Buffer.from(encrypted.encrypted, 'base64').toString('utf-8');
    return JSON.parse(data);
  }
}

// Singleton instance
let edgeNetworkingInstance = null;

export function getEdgeNetworking() {
  if (!edgeNetworkingInstance) {
    edgeNetworkingInstance = new EdgeNetworking();
  }
  return edgeNetworkingInstance;
}

