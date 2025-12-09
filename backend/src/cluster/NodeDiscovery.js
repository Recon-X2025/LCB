import dgram from 'dgram';
import { EventEmitter } from 'events';
import os from 'os';

/**
 * Node Discovery using UDP Multicast Beacons
 */
export class NodeDiscovery extends EventEmitter {
  constructor(config = {}) {
    super();
    this.port = config.port || 8888;
    this.multicastAddress = config.multicastAddress || '224.0.0.1';
    this.beaconInterval = config.beaconInterval || 3000; // 3 seconds
    this.nodeTimeout = config.nodeTimeout || 10000; // 10 seconds
    this.nodeId = config.nodeId || this.generateNodeId();
    this.nodeInfo = config.nodeInfo || {};
    
    this.socket = null;
    this.beaconTimer = null;
    this.discoveredNodes = new Map();
    this.timeoutTimers = new Map();
    this.isRunning = false;
  }

  generateNodeId() {
    const hostname = os.hostname();
    const timestamp = Date.now();
    const random = Math.random().toString(36).substr(2, 9);
    return `${hostname}-${timestamp}-${random}`;
  }

  getLocalIPs() {
    const interfaces = os.networkInterfaces();
    const ips = [];
    
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal) {
          ips.push(iface.address);
        }
      }
    }
    
    return ips;
  }

  async start() {
    if (this.isRunning) {
      return;
    }

    this.socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    
    // Join multicast group
    this.socket.on('listening', () => {
      this.socket.addMembership(this.multicastAddress);
      const address = this.socket.address();
      console.log(`✓ Node discovery listening on ${address.address}:${address.port}`);
    });

    // Handle incoming messages
    this.socket.on('message', (msg, rinfo) => {
      try {
        const data = JSON.parse(msg.toString());
        this.handleBeacon(data, rinfo);
      } catch (err) {
        console.error('Error parsing beacon:', err);
      }
    });

    // Bind socket
    await new Promise((resolve, reject) => {
      this.socket.bind(this.port, () => {
        this.isRunning = true;
        this.startBeaconing();
        resolve();
      });
      this.socket.on('error', reject);
    });

    // Start cleanup timer
    this.startCleanupTimer();
  }

  startBeaconing() {
    this.beaconTimer = setInterval(() => {
      this.sendBeacon();
    }, this.beaconInterval);
    
    // Send initial beacon
    this.sendBeacon();
  }

  sendBeacon() {
    if (!this.socket || !this.isRunning) {
      return;
    }

    const beacon = {
      type: 'beacon',
      nodeId: this.nodeId,
      timestamp: Date.now(),
      info: {
        ...this.nodeInfo,
        ips: this.getLocalIPs(),
        port: this.nodeInfo.port || 3001
      }
    };

    const message = Buffer.from(JSON.stringify(beacon));
    
    this.socket.send(
      message,
      0,
      message.length,
      this.port,
      this.multicastAddress,
      (err) => {
        if (err) {
          console.error('Error sending beacon:', err);
        }
      }
    );
  }

  handleBeacon(data, rinfo) {
    if (data.type !== 'beacon' || data.nodeId === this.nodeId) {
      return; // Ignore own beacons
    }

    const nodeId = data.nodeId;
    const nodeInfo = {
      ...data.info,
      address: rinfo.address,
      lastSeen: Date.now()
    };

    // Check if this is a new node
    const isNewNode = !this.discoveredNodes.has(nodeId);
    
    // Update or add node
    this.discoveredNodes.set(nodeId, nodeInfo);

    // Reset timeout timer
    if (this.timeoutTimers.has(nodeId)) {
      clearTimeout(this.timeoutTimers.get(nodeId));
    }

    const timeoutTimer = setTimeout(() => {
      this.handleNodeTimeout(nodeId);
    }, this.nodeTimeout);

    this.timeoutTimers.set(nodeId, timeoutTimer);

    // Emit events
    if (isNewNode) {
      this.emit('node-discovered', { nodeId, info: nodeInfo });
      console.log(`✓ Discovered node: ${nodeId} at ${nodeInfo.address}`);
    } else {
      this.emit('node-updated', { nodeId, info: nodeInfo });
    }
  }

  handleNodeTimeout(nodeId) {
    const nodeInfo = this.discoveredNodes.get(nodeId);
    this.discoveredNodes.delete(nodeId);
    this.timeoutTimers.delete(nodeId);
    
    this.emit('node-lost', { nodeId, info: nodeInfo });
    console.log(`✗ Node lost: ${nodeId}`);
  }

  startCleanupTimer() {
    setInterval(() => {
      const now = Date.now();
      for (const [nodeId, info] of this.discoveredNodes.entries()) {
        if (now - info.lastSeen > this.nodeTimeout) {
          this.handleNodeTimeout(nodeId);
        }
      }
    }, 1000);
  }

  getDiscoveredNodes() {
    return Array.from(this.discoveredNodes.entries()).map(([nodeId, info]) => ({
      nodeId,
      ...info
    }));
  }

  getNodeCount() {
    return this.discoveredNodes.size;
  }

  async stop() {
    this.isRunning = false;
    
    if (this.beaconTimer) {
      clearInterval(this.beaconTimer);
      this.beaconTimer = null;
    }

    for (const timer of this.timeoutTimers.values()) {
      clearTimeout(timer);
    }
    this.timeoutTimers.clear();

    if (this.socket) {
      return new Promise((resolve) => {
        this.socket.close(() => {
          this.socket = null;
          resolve();
        });
      });
    }
  }
}

