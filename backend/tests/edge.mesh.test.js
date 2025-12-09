/**
 * Tests for Edge Mesh Networking
 */

import { describe, it, before, after, beforeEach } from 'mocha';
import { expect } from 'chai';
import { EdgeMesh, getEdgeMesh } from '../src/cluster/mesh.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { EdgeNetworking } from '../src/cluster/networking/EdgeNetworking.js';

describe('Edge Mesh Networking', () => {
  let mesh1, mesh2, mesh3;
  let storageManager;
  let edgeNetworking1, edgeNetworking2, edgeNetworking3;

  before(async () => {
    storageManager = getStorageManager();
    await storageManager.initialize();
  });

  beforeEach(() => {
    // Create three mesh nodes
    edgeNetworking1 = new EdgeNetworking({ nodeId: 'node-1', port: 8891 });
    edgeNetworking2 = new EdgeNetworking({ nodeId: 'node-2', port: 8892 });
    edgeNetworking3 = new EdgeNetworking({ nodeId: 'node-3', port: 8893 });

    mesh1 = new EdgeMesh({ nodeId: 'mesh-1' });
    mesh2 = new EdgeMesh({ nodeId: 'mesh-2' });
    mesh3 = new EdgeMesh({ nodeId: 'mesh-3' });

    // Override edge networking for testing
    mesh1.edgeNetworking = edgeNetworking1;
    mesh2.edgeNetworking = edgeNetworking2;
    mesh3.edgeNetworking = edgeNetworking3;
  });

  after(async () => {
    if (mesh1) await mesh1.cleanup();
    if (mesh2) await mesh2.cleanup();
    if (mesh3) await mesh3.cleanup();
  });

  describe('Initialization', () => {
    it('should initialize mesh network', async () => {
      await mesh1.initialize();

      expect(mesh1.initialized).to.be.true;
      expect(mesh1.peers).to.not.be.null;
      expect(mesh1.routingTable).to.not.be.null;
    });
  });

  describe('Peer Management', () => {
    it('should handle peer connections', async () => {
      await mesh1.initialize();
      await mesh2.initialize();

      // Simulate peer connection
      mesh1.handlePeerConnected('node-2', {});

      expect(mesh1.peers.has('node-2')).to.be.true;
      expect(mesh1.telemetry.has('node-2')).to.be.true;
    });

    it('should handle peer disconnections', async () => {
      await mesh1.initialize();

      mesh1.handlePeerConnected('node-2', {});
      mesh1.handlePeerDisconnected('node-2');

      expect(mesh1.peers.has('node-2')).to.be.false;
      expect(mesh1.telemetry.has('node-2')).to.be.false;
    });
  });

  describe('Route Selection', () => {
    it('should find direct route to peer', async () => {
      await mesh1.initialize();

      mesh1.peers.set('node-2', {
        nodeId: 'node-2',
        connected: true,
        routes: new Map()
      });

      const route = mesh1.findRoute('node-2');

      expect(route).to.not.be.null;
      expect(route.destination).to.equal('node-2');
      expect(route.nextHop).to.equal('node-2');
      expect(route.hops).to.equal(1);
    });

    it('should calculate route cost based on latency and bandwidth', async () => {
      await mesh1.initialize();

      mesh1.telemetry.set('node-2', {
        latency: [10, 12, 11],
        bandwidth: [1000000, 1200000, 1100000], // ~1MB/s
        packetLoss: 0
      });

      const cost = mesh1.calculateRouteCost('node-2');

      expect(cost).to.be.a('number');
      expect(cost).to.be.greaterThan(0);
    });

    it('should select route with lowest cost', async () => {
      await mesh1.initialize();

      // Add two peers with different costs
      mesh1.peers.set('node-2', {
        nodeId: 'node-2',
        connected: true,
        routes: new Map()
      });

      mesh1.peers.set('node-3', {
        nodeId: 'node-3',
        connected: true,
        routes: new Map()
      });

      // Set different telemetry
      mesh1.telemetry.set('node-2', {
        latency: [10],
        bandwidth: [1000000],
        packetLoss: 0
      });

      mesh1.telemetry.set('node-3', {
        latency: [100],
        bandwidth: [100000],
        packetLoss: 0
      });

      // Both peers have route to destination
      mesh1.peers.get('node-2').routes.set('destination', {
        destination: 'destination',
        cost: 10,
        hops: 1
      });

      mesh1.peers.get('node-3').routes.set('destination', {
        destination: 'destination',
        cost: 10,
        hops: 1
      });

      const route = mesh1.findRoute('destination');

      expect(route).to.not.be.null;
      // Should prefer node-2 (lower cost)
      expect(route.nextHop).to.equal('node-2');
    });
  });

  describe('Compression', () => {
    it('should compress large payloads', async () => {
      await mesh1.initialize();

      const largeData = Buffer.alloc(5000); // 5KB
      const shouldCompress = mesh1.shouldCompress(largeData, null, {});

      expect(shouldCompress).to.be.true;
    });

    it('should not compress small payloads', async () => {
      await mesh1.initialize();

      const smallData = Buffer.alloc(100); // 100 bytes
      const shouldCompress = mesh1.shouldCompress(smallData, null, {});

      expect(shouldCompress).to.be.false;
    });

    it('should compress when bandwidth is low', async () => {
      await mesh1.initialize();

      const telemetry = {
        latency: [],
        bandwidth: [100000], // 100KB/s (low)
        packetLoss: 0
      };

      const data = Buffer.alloc(2000); // 2KB
      const shouldCompress = mesh1.shouldCompress(data, telemetry, {});

      expect(shouldCompress).to.be.true;
    });

    it('should respect explicit compression option', async () => {
      await mesh1.initialize();

      const smallData = Buffer.alloc(100);
      
      expect(mesh1.shouldCompress(smallData, null, { compress: true })).to.be.true;
      expect(mesh1.shouldCompress(smallData, null, { compress: false })).to.be.false;
    });
  });

  describe('Multi-Node Scenario', () => {
    it('should maintain connectivity with 3 nodes', async function() {
      this.timeout(10000);

      await mesh1.initialize();
      await mesh2.initialize();
      await mesh3.initialize();

      // Connect nodes: mesh1 <-> mesh2 <-> mesh3
      mesh1.handlePeerConnected('node-2', {});
      mesh2.handlePeerConnected('node-1', {});
      mesh2.handlePeerConnected('node-3', {});
      mesh3.handlePeerConnected('node-2', {});

      // Setup routes
      mesh2.peers.get('node-1').routes = new Map();
      mesh2.peers.get('node-3').routes = new Map();
      mesh2.peers.get('node-1').routes.set('mesh-1', {
        destination: 'mesh-1',
        cost: 10,
        hops: 1
      });
      mesh2.peers.get('node-3').routes.set('mesh-3', {
        destination: 'mesh-3',
        cost: 10,
        hops: 1
      });

      // Exchange routing info
      await mesh2.exchangeRoutingInfo('node-1');
      await mesh2.exchangeRoutingInfo('node-3');

      // mesh1 should find route to mesh3 through mesh2
      const route = mesh1.findRoute('mesh-3');

      expect(route).to.not.be.null;
      expect(route.nextHop).to.equal('node-2');
      expect(route.hops).to.equal(2);
    });

    it('should handle route failover when path degrades', async function() {
      this.timeout(10000);

      await mesh1.initialize();
      await mesh2.initialize();
      await mesh3.initialize();

      // Connect all nodes
      mesh1.handlePeerConnected('node-2', {});
      mesh1.handlePeerConnected('node-3', {});
      mesh2.handlePeerConnected('node-1', {});
      mesh2.handlePeerConnected('node-3', {});
      mesh3.handlePeerConnected('node-1', {});
      mesh3.handlePeerConnected('node-2', {});

      // Setup routes to destination
      const destination = 'destination';
      
      // Both node-2 and node-3 have routes to destination
      mesh2.peers.get('node-1').routes = new Map();
      mesh2.peers.get('node-3').routes = new Map();
      mesh2.peers.get('node-1').routes.set(destination, {
        destination,
        cost: 10,
        hops: 1
      });
      mesh2.peers.get('node-3').routes.set(destination, {
        destination,
        cost: 10,
        hops: 1
      });

      mesh3.peers.get('node-1').routes = new Map();
      mesh3.peers.get('node-2').routes = new Map();
      mesh3.peers.get('node-1').routes.set(destination, {
        destination,
        cost: 10,
        hops: 1
      });
      mesh3.peers.get('node-2').routes.set(destination, {
        destination,
        cost: 10,
        hops: 1
      });

      // Set telemetry - node-2 has better connection initially
      mesh1.telemetry.set('node-2', {
        latency: [10],
        bandwidth: [1000000],
        packetLoss: 0
      });

      mesh1.telemetry.set('node-3', {
        latency: [100],
        bandwidth: [100000],
        packetLoss: 0
      });

      // Find initial route (should use node-2)
      let route = mesh1.findRoute(destination);
      expect(route.nextHop).to.equal('node-2');

      // Simulate path degradation - node-2 connection degrades
      mesh1.telemetry.set('node-2', {
        latency: [1000],
        bandwidth: [10000],
        packetLoss: 0.5
      });

      // Find alternate route (should switch to node-3)
      const alternateRoute = mesh1.findAlternateRoute(destination);
      
      expect(alternateRoute).to.not.be.null;
      expect(alternateRoute.nextHop).to.equal('node-3');
    });
  });

  describe('Telemetry', () => {
    it('should track per-connection stats', async () => {
      await mesh1.initialize();

      mesh1.handlePeerConnected('node-2', {});

      const telemetry = mesh1.telemetry.get('node-2');
      expect(telemetry).to.not.be.null;
      expect(telemetry).to.have.property('latency');
      expect(telemetry).to.have.property('bandwidth');
      expect(telemetry).to.have.property('bytesSent');
      expect(telemetry).to.have.property('bytesReceived');
    });

    it('should calculate average latency', async () => {
      await mesh1.initialize();

      const telemetry = {
        latency: [10, 12, 11, 13, 10],
        bandwidth: [],
        packetLoss: 0
      };

      const avgLatency = mesh1.getAverageLatency(telemetry);
      expect(avgLatency).to.be.closeTo(11.2, 0.1);
    });

    it('should calculate average bandwidth', async () => {
      await mesh1.initialize();

      const telemetry = {
        latency: [],
        bandwidth: [1000000, 1200000, 1100000],
        packetLoss: 0
      };

      const avgBandwidth = mesh1.getAverageBandwidth(telemetry);
      expect(avgBandwidth).to.be.closeTo(1100000, 10000);
    });

    it('should enable adaptive compression based on bandwidth', async () => {
      await mesh1.initialize();

      const telemetry = {
        latency: [],
        bandwidth: [500000], // 500KB/s (low)
        packetLoss: 0,
        compressionEnabled: false
      };

      mesh1.telemetry.set('node-2', telemetry);
      mesh1.updateTelemetry();

      // Compression should be enabled for low bandwidth
      expect(telemetry.compressionEnabled).to.be.true;
    });
  });

  describe('Stats', () => {
    it('should return mesh statistics', async () => {
      await mesh1.initialize();

      mesh1.handlePeerConnected('node-2', {});
      mesh1.handlePeerConnected('node-3', {});

      const stats = mesh1.getStats();

      expect(stats).to.have.property('nodeId', 'mesh-1');
      expect(stats).to.have.property('peers', 2);
      expect(stats).to.have.property('routes');
      expect(stats).to.have.property('telemetry');
    });

    it('should return routing table', async () => {
      await mesh1.initialize();

      mesh1.peers.set('node-2', {
        nodeId: 'node-2',
        connected: true,
        routes: new Map()
      });

      mesh1.routingTable.set('destination', {
        destination: 'destination',
        nextHop: 'node-2',
        cost: 10,
        hops: 1,
        path: ['mesh-1', 'node-2']
      });

      const routingTable = mesh1.getRoutingTable();

      expect(routingTable).to.be.an('array');
      expect(routingTable.length).to.equal(1);
      expect(routingTable[0].destination).to.equal('destination');
    });
  });
});

