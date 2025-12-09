/**
 * Edge Mesh Networking - Bandwidth-aware routing with compression
 * Peer-to-peer overlay network for intermittent WAN environments
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getEdgeNetworking } from './networking/EdgeNetworking.js';
import crypto from 'crypto';
import { gzipSync, gunzipSync } from 'zlib';

// LZ4 compression (fallback to zlib if lz4 not available)
let lz4 = null;

async function getCompression() {
  if (lz4) return lz4;
  
  try {
    const lz4Module = await import('lz4');
    lz4 = {
      compress: (data) => lz4Module.compress(data),
      decompress: (data) => lz4Module.decompress(data)
    };
  } catch (err) {
    // Fallback to zlib
    lz4 = {
      compress: (data) => gzipSync(data),
      decompress: (data) => gunzipSync(data)
    };
  }
  
  return lz4;
}

export class EdgeMesh extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.edgeNetworking = null;
    this.config = {
      nodeId: config.nodeId || this.generateNodeId(),
      enableCompression: config.enableCompression !== false,
      compressionThreshold: config.compressionThreshold || 1024, // 1KB
      routeUpdateInterval: config.routeUpdateInterval || 5000, // 5s
      bandwidthWindow: config.bandwidthWindow || 60000, // 60s
      maxHops: config.maxHops || 5,
      ...config
    };
    
    this.peers = new Map(); // nodeId -> peer info
    this.routes = new Map(); // destination -> route info
    this.connections = new Map(); // nodeId -> connection
    this.telemetry = new Map(); // nodeId -> telemetry data
    this.routingTable = new Map(); // destination -> best route
    this.initialized = false;
  }

  /**
   * Initialize mesh network
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    this.edgeNetworking = getEdgeNetworking();
    await this.edgeNetworking.initialize();

    // Setup edge networking event handlers
    this.edgeNetworking.on('peer-connected', ({ peerId, socket }) => {
      this.handlePeerConnected(peerId, socket);
      this.setupMessageHandler(peerId, socket);
    });

    this.edgeNetworking.on('peer-disconnected', ({ peerId }) => {
      this.handlePeerDisconnected(peerId);
    });

    // Start route updates
    this.startRouteUpdates();

    this.initialized = true;
    console.log('✓ Edge mesh initialized');
  }

  /**
   * Setup message handler for peer connection
   */
  setupMessageHandler(peerId, socket) {
    let buffer = Buffer.alloc(0);

    socket.on('data', async (data) => {
      buffer = Buffer.concat([buffer, data]);

      while (buffer.length >= 5) {
        // Read header
        const compressed = buffer.readUInt8(0) === 1;
        const payloadLength = buffer.readUInt32BE(1);
        const totalLength = 5 + payloadLength;

        if (buffer.length < totalLength) {
          break; // Wait for more data
        }

        // Extract payload
        const payload = buffer.slice(5, totalLength);
        buffer = buffer.slice(totalLength);

        // Decompress if needed
        let messageData = payload;
        if (compressed) {
          try {
            const compression = await getCompression();
            messageData = compression.decompress(payload);
          } catch (err) {
            console.error(`Failed to decompress message from ${peerId}:`, err);
            continue;
          }
        }

        // Parse message
        try {
          const message = JSON.parse(messageData.toString());
          await this.handleMessage(peerId, message);
        } catch (err) {
          console.error(`Failed to parse message from ${peerId}:`, err);
        }
      }
    });
  }

  /**
   * Handle peer connection
   */
  handlePeerConnected(peerId, socket) {
    // Initialize telemetry for peer
    this.telemetry.set(peerId, {
      latency: [],
      bandwidth: [],
      packetLoss: 0,
      lastUpdate: Date.now(),
      compressionEnabled: false,
      bytesSent: 0,
      bytesReceived: 0,
      packetsSent: 0,
      packetsReceived: 0
    });

    // Store connection
    this.connections.set(peerId, socket);

    // Exchange routing information
    this.exchangeRoutingInfo(peerId);

    this.emit('peer-connected', { peerId });
  }

  /**
   * Handle peer disconnection
   */
  handlePeerDisconnected(peerId) {
    this.connections.delete(peerId);
    this.telemetry.delete(peerId);
    
    // Remove routes through this peer
    for (const [destination, route] of this.routingTable.entries()) {
      if (route.nextHop === peerId) {
        this.routingTable.delete(destination);
        this.findAlternateRoute(destination);
      }
    }

    this.emit('peer-disconnected', { peerId });
  }

  /**
   * Exchange routing information with peer
   */
  async exchangeRoutingInfo(peerId) {
    const routingInfo = {
      nodeId: this.config.nodeId,
      peers: Array.from(this.peers.keys()),
      routes: Array.from(this.routingTable.entries()).map(([dest, route]) => ({
        destination: dest,
        nextHop: route.nextHop,
        cost: route.cost,
        hops: route.hops
      })),
      timestamp: Date.now()
    };

    await this.sendToPeer(peerId, {
      type: 'routing-update',
      data: routingInfo
    });
  }

  /**
   * Send message to peer with compression
   */
  async sendToPeer(peerId, message, options = {}) {
    const connection = this.edgeNetworking.connections.get(peerId);
    if (!connection) {
      throw new Error(`Not connected to peer ${peerId}`);
    }

    // Serialize message
    const data = Buffer.from(JSON.stringify(message));
    
    // Determine if compression should be used
    const telemetry = this.telemetry.get(peerId);
    const shouldCompress = this.shouldCompress(data, telemetry, options);

    let payload = data;
    if (shouldCompress && this.config.enableCompression) {
      const compression = await getCompression();
      payload = compression.compress(data);
      if (telemetry) {
        telemetry.compressionEnabled = true;
      }
    }

    // Add header
    const header = Buffer.alloc(5);
    header.writeUInt8(shouldCompress ? 1 : 0, 0);
    header.writeUInt32BE(payload.length, 1);

    // Send
    connection.write(Buffer.concat([header, payload]));

    // Update telemetry
    if (telemetry) {
      telemetry.bytesSent += payload.length;
      telemetry.packetsSent++;
      telemetry.lastUpdate = Date.now();
    }

    this.emit('message-sent', { peerId, size: payload.length, compressed: shouldCompress });
  }

  /**
   * Determine if compression should be used
   */
  shouldCompress(data, telemetry, options) {
    // Always compress if explicitly requested
    if (options.compress === true) return true;
    if (options.compress === false) return false;

    // Check size threshold
    if (data.length < this.config.compressionThreshold) {
      return false;
    }

    // Check telemetry for bandwidth constraints
    if (telemetry) {
      const avgBandwidth = this.getAverageBandwidth(telemetry);
      // Compress if bandwidth is low
      if (avgBandwidth < 1000000) { // < 1MB/s
        return true;
      }
    }

    return false;
  }

  /**
   * Get average bandwidth from telemetry
   */
  getAverageBandwidth(telemetry) {
    if (!telemetry.bandwidth || telemetry.bandwidth.length === 0) {
      return Infinity; // Unknown bandwidth, assume good
    }

    const recent = telemetry.bandwidth.slice(-10); // Last 10 measurements
    return recent.reduce((sum, b) => sum + b, 0) / recent.length;
  }

  /**
   * Find best route to destination
   */
  findRoute(destination) {
    // Direct connection
    if (this.peers.has(destination)) {
      return {
        destination,
        nextHop: destination,
        cost: this.calculateRouteCost(destination),
        hops: 1,
        path: [this.config.nodeId, destination]
      };
    }

    // Check routing table
    if (this.routingTable.has(destination)) {
      return this.routingTable.get(destination);
    }

    // Find route through peers
    let bestRoute = null;
    let bestCost = Infinity;

    for (const [peerId, peer] of this.peers.entries()) {
      // Check if peer has route to destination
      const peerRoute = this.getPeerRoute(peerId, destination);
      if (peerRoute) {
        const totalCost = this.calculateRouteCost(peerId) + peerRoute.cost;
        if (totalCost < bestCost) {
          bestCost = totalCost;
          bestRoute = {
            destination,
            nextHop: peerId,
            cost: totalCost,
            hops: peerRoute.hops + 1,
            path: [this.config.nodeId, ...peerRoute.path]
          };
        }
      }
    }

    if (bestRoute) {
      this.routingTable.set(destination, bestRoute);
    }

    return bestRoute;
  }

  /**
   * Calculate route cost based on latency and bandwidth
   */
  calculateRouteCost(peerId) {
    const telemetry = this.telemetry.get(peerId);
    if (!telemetry) {
      return 1000; // High cost for unknown
    }

    // Get average latency
    const avgLatency = this.getAverageLatency(telemetry);
    const avgBandwidth = this.getAverageBandwidth(telemetry);

    // Cost = latency (ms) + (1 / bandwidth in MB/s) * 1000
    const latencyCost = avgLatency;
    const bandwidthCost = avgBandwidth > 0 ? (1 / (avgBandwidth / 1000000)) * 1000 : 10000;
    const packetLossCost = telemetry.packetLoss * 100;

    return latencyCost + bandwidthCost + packetLossCost;
  }

  /**
   * Get average latency from telemetry
   */
  getAverageLatency(telemetry) {
    if (!telemetry.latency || telemetry.latency.length === 0) {
      return 100; // Default latency
    }

    const recent = telemetry.latency.slice(-10); // Last 10 measurements
    return recent.reduce((sum, l) => sum + l, 0) / recent.length;
  }

  /**
   * Get route from peer
   */
  getPeerRoute(peerId, destination) {
    const peer = this.peers.get(peerId);
    if (!peer || !peer.routes) {
      return null;
    }

    return peer.routes.get(destination);
  }

  /**
   * Find alternate route when primary fails
   */
  findAlternateRoute(destination) {
    // Remove failed route
    this.routingTable.delete(destination);

    // Find new route
    const newRoute = this.findRoute(destination);
    if (newRoute) {
      this.emit('route-changed', { destination, route: newRoute });
    } else {
      this.emit('route-lost', { destination });
    }

    return newRoute;
  }

  /**
   * Send message to destination via mesh
   */
  async sendMessage(destination, message, options = {}) {
    const route = this.findRoute(destination);
    if (!route) {
      throw new Error(`No route to destination: ${destination}`);
    }

    // Check hop count
    if (route.hops > this.config.maxHops) {
      throw new Error(`Route exceeds max hops: ${route.hops} > ${this.config.maxHops}`);
    }

    // Add routing header
    const routedMessage = {
      type: 'routed-message',
      destination,
      source: this.config.nodeId,
      hops: 0,
      maxHops: this.config.maxHops,
      payload: message
    };

    // Send to next hop
    try {
      await this.sendToPeer(route.nextHop, routedMessage, options);
      this.emit('message-routed', { destination, route, message });
    } catch (err) {
      // Route failed, find alternate
      console.warn(`Route to ${destination} failed, finding alternate...`);
      const alternateRoute = this.findAlternateRoute(destination);
      
      if (alternateRoute) {
        // Retry with alternate route
        await this.sendToPeer(alternateRoute.nextHop, routedMessage, options);
        this.emit('route-failover', { destination, oldRoute: route, newRoute: alternateRoute });
      } else {
        throw new Error(`No alternate route to ${destination}`);
      }
    }
  }

  /**
   * Handle incoming message
   */
  async handleMessage(peerId, message) {
    // Update telemetry
    const telemetry = this.telemetry.get(peerId);
    if (telemetry) {
      telemetry.bytesReceived += message.length || 0;
      telemetry.packetsReceived++;
    }

    // Handle routing updates
    if (message.type === 'routing-update') {
      await this.handleRoutingUpdate(peerId, message.data);
      return;
    }

    // Handle routed messages
    if (message.type === 'routed-message') {
      await this.handleRoutedMessage(peerId, message);
      return;
    }

    // Emit for application handling
    this.emit('message', { peerId, message });
  }

  /**
   * Handle routing update from peer
   */
  async handleRoutingUpdate(peerId, routingInfo) {
    // Update peer info
    if (!this.peers.has(peerId)) {
      this.peers.set(peerId, {
        nodeId: peerId,
        connected: true,
        routes: new Map()
      });
    }

    const peer = this.peers.get(peerId);
    
    // Update routes
    if (routingInfo.routes) {
      for (const routeInfo of routingInfo.routes) {
        peer.routes.set(routeInfo.destination, {
          destination: routeInfo.destination,
          nextHop: routeInfo.nextHop,
          cost: routeInfo.cost + this.calculateRouteCost(peerId),
          hops: routeInfo.hops + 1,
          path: [this.config.nodeId, peerId, ...routeInfo.path]
        });
      }
    }

    // Update routing table
    this.updateRoutingTable();
  }

  /**
   * Handle routed message
   */
  async handleRoutedMessage(peerId, message) {
    // Check if message is for us
    if (message.destination === this.config.nodeId) {
      this.emit('message', { peerId: message.source, message: message.payload });
      return;
    }

    // Forward message
    message.hops++;
    if (message.hops > message.maxHops) {
      console.warn(`Message exceeded max hops: ${message.hops}`);
      return;
    }

    const route = this.findRoute(message.destination);
    if (route) {
      await this.sendToPeer(route.nextHop, message);
    } else {
      console.warn(`No route to forward message to ${message.destination}`);
    }
  }

  /**
   * Update routing table
   */
  updateRoutingTable() {
    // Recalculate best routes
    for (const [peerId, peer] of this.peers.entries()) {
      if (peer.routes) {
        for (const [destination, route] of peer.routes.entries()) {
          const currentRoute = this.routingTable.get(destination);
          const routeCost = route.cost;

          if (!currentRoute || routeCost < currentRoute.cost) {
            this.routingTable.set(destination, {
              ...route,
              nextHop: peerId
            });
          }
        }
      }
    }
  }

  /**
   * Start route updates
   */
  startRouteUpdates() {
    setInterval(() => {
      // Update telemetry
      this.updateTelemetry();

      // Exchange routing info with all peers
      for (const peerId of this.peers.keys()) {
        this.exchangeRoutingInfo(peerId);
      }

      // Update routing table
      this.updateRoutingTable();
    }, this.config.routeUpdateInterval);
  }

  /**
   * Update telemetry
   */
  updateTelemetry() {
    for (const [peerId, telemetry] of this.telemetry.entries()) {
      // Measure latency (ping)
      this.measureLatency(peerId).then(latency => {
        if (telemetry.latency.length >= 100) {
          telemetry.latency.shift();
        }
        telemetry.latency.push(latency);
      });

      // Measure bandwidth
      this.measureBandwidth(peerId).then(bandwidth => {
        if (telemetry.bandwidth.length >= 100) {
          telemetry.bandwidth.shift();
        }
        telemetry.bandwidth.push(bandwidth);
      });

      // Adaptive compression
      const avgBandwidth = this.getAverageBandwidth(telemetry);
      telemetry.compressionEnabled = avgBandwidth < 1000000; // < 1MB/s
    }
  }

  /**
   * Measure latency to peer
   */
  async measureLatency(peerId) {
    const startTime = Date.now();
    try {
      await this.sendToPeer(peerId, { type: 'ping', timestamp: startTime });
      // In real implementation, would wait for pong
      return Date.now() - startTime;
    } catch (err) {
      return 1000; // High latency on error
    }
  }

  /**
   * Measure bandwidth to peer
   */
  async measureBandwidth(peerId) {
    // Send test packet and measure time
    const testSize = 1024; // 1KB test
    const startTime = Date.now();
    
    try {
      const testData = Buffer.alloc(testSize);
      await this.sendToPeer(peerId, { type: 'bandwidth-test', data: testData.toString('base64') });
      const duration = Date.now() - startTime;
      
      // Calculate bandwidth (bytes per second)
      return (testSize * 1000) / duration;
    } catch (err) {
      return 0; // No bandwidth on error
    }
  }

  /**
   * Get mesh statistics
   */
  getStats() {
    return {
      nodeId: this.config.nodeId,
      peers: this.peers.size,
      routes: this.routingTable.size,
      connections: this.connections.size,
      telemetry: Object.fromEntries(
        Array.from(this.telemetry.entries()).map(([id, data]) => [
          id,
          {
            latency: this.getAverageLatency(data),
            bandwidth: this.getAverageBandwidth(data),
            compressionEnabled: data.compressionEnabled,
            bytesSent: data.bytesSent,
            bytesReceived: data.bytesReceived,
            packetsSent: data.packetsSent,
            packetsReceived: data.packetsReceived
          }
        ])
      )
    };
  }

  /**
   * Get routing table
   */
  getRoutingTable() {
    return Array.from(this.routingTable.entries()).map(([destination, route]) => ({
      destination,
      nextHop: route.nextHop,
      cost: route.cost,
      hops: route.hops,
      path: route.path
    }));
  }

  /**
   * Generate node ID
   */
  generateNodeId() {
    return `mesh-node-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  }

  /**
   * Cleanup
   */
  async cleanup() {
    // Stop route updates
    if (this.routeUpdateTimer) {
      clearInterval(this.routeUpdateTimer);
    }

    // Close connections
    for (const [peerId, connection] of this.connections.entries()) {
      connection.end();
    }
    this.connections.clear();
    this.peers.clear();
    this.routes.clear();
    this.telemetry.clear();
    this.routingTable.clear();
  }
}

// Singleton instance
let edgeMeshInstance = null;

export function getEdgeMesh(config = {}) {
  if (!edgeMeshInstance) {
    edgeMeshInstance = new EdgeMesh(config);
  }
  return edgeMeshInstance;
}

