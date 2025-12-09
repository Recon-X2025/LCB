import { NodeDiscovery } from './NodeDiscovery.js';
import { LeaderElection } from './LeaderElection.js';
import { GossipProtocol } from './GossipProtocol.js';
import { EventEmitter } from 'events';
import http from 'http';

/**
 * Cluster Manager - Orchestrates discovery, election, and gossip
 */
export class ClusterManager extends EventEmitter {
  constructor(config = {}) {
    super();
    this.config = config;
    this.nodeId = config.nodeId || this.generateNodeId();
    this.port = config.port || 3001;
    this.clusterPort = config.clusterPort || 8889;
    
    // Components
    this.discovery = null;
    this.election = null;
    this.gossip = null;
    
    // Cluster state
    this.nodes = [];
    this.leader = null;
    this.isLeader = false;
    this.replicationFactor = config.replicationFactor || 1;
    
    // HTTP server for cluster communication
    this.clusterServer = null;
  }

  generateNodeId() {
    const os = require('os');
    const hostname = os.hostname();
    const timestamp = Date.now();
    const random = Math.random().toString(36).substr(2, 9);
    return `${hostname}-${timestamp}-${random}`;
  }

  /**
   * Initialize cluster manager
   */
  async initialize() {
    // Initialize node discovery
    this.discovery = new NodeDiscovery({
      nodeId: this.nodeId,
      port: 8888,
      nodeInfo: {
        port: this.port,
        clusterPort: this.clusterPort
      }
    });

    // Initialize leader election
    this.election = new LeaderElection(this.nodeId, []);

    // Initialize gossip protocol
    this.gossip = new GossipProtocol(this.nodeId);

    // Setup event handlers
    this.setupEventHandlers();

    // Start components
    await this.discovery.start();
    this.election.start();
    this.gossip.start();

    // Start cluster HTTP server
    await this.startClusterServer();

    console.log(`✓ Cluster manager initialized (Node ID: ${this.nodeId})`);
  }

  setupEventHandlers() {
    // Discovery events
    this.discovery.on('node-discovered', ({ nodeId, info }) => {
      this.updateNodes();
      this.emit('node-discovered', { nodeId, info });
    });

    this.discovery.on('node-lost', ({ nodeId }) => {
      this.updateNodes();
      this.emit('node-lost', { nodeId });
    });

    // Election events
    this.election.on('leader-elected', ({ leaderId, term }) => {
      this.leader = leaderId;
      this.isLeader = leaderId === this.nodeId;
      this.emit('leader-changed', { leaderId, isLeader: this.isLeader });
      console.log(`✓ Leader elected: ${leaderId} (Term: ${term})`);
    });

    // Gossip events
    this.gossip.on('gossip-send', (message) => {
      this.broadcastGossip(message);
    });

    this.gossip.on('metadata-synced', ({ fromNode }) => {
      this.emit('metadata-synced', { fromNode });
    });
  }

  updateNodes() {
    const discovered = this.discovery.getDiscoveredNodes();
    this.nodes = discovered;
    this.election.updateNodes(discovered);
  }

  /**
   * Broadcast gossip to other nodes
   */
  broadcastGossip(message) {
    for (const node of this.nodes) {
      this.sendGossipToNode(node, message);
    }
  }

  /**
   * Send gossip message to a specific node
   */
  sendGossipToNode(node, message) {
    const options = {
      hostname: node.address,
      port: node.clusterPort || 8889,
      path: '/cluster/gossip',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      // Handle response if needed
    });

    req.on('error', (err) => {
      // Ignore errors (node might be down)
    });

    req.write(JSON.stringify(message));
    req.end();
  }

  /**
   * Start cluster HTTP server for inter-node communication
   */
  async startClusterServer() {
    return new Promise((resolve, reject) => {
      this.clusterServer = http.createServer((req, res) => {
        this.handleClusterRequest(req, res);
      });

      this.clusterServer.listen(this.clusterPort, () => {
        console.log(`✓ Cluster server listening on port ${this.clusterPort}`);
        resolve();
      });

      this.clusterServer.on('error', reject);
    });
  }

  /**
   * Handle cluster HTTP requests
   */
  handleClusterRequest(req, res) {
    const url = new URL(req.url, `http://${req.headers.host}`);
    
    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'application/json');

    if (url.pathname === '/cluster/gossip' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => {
        body += chunk.toString();
      });
      req.on('end', () => {
        try {
          const message = JSON.parse(body);
          const updated = this.gossip.processGossipMessage(message);
          res.writeHead(200);
          res.end(JSON.stringify({ success: true, updated }));
        } catch (err) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: err.message }));
        }
      });
    } else if (url.pathname === '/cluster/status' && req.method === 'GET') {
      res.writeHead(200);
      res.end(JSON.stringify(this.getClusterStatus()));
    } else {
      res.writeHead(404);
      res.end(JSON.stringify({ error: 'Not found' }));
    }
  }

  /**
   * Join cluster by connecting to a specific node
   */
  async joinCluster(targetAddress) {
    console.log(`Joining cluster at ${targetAddress}...`);
    
    // The discovery will automatically find other nodes via multicast
    // This is mainly for explicit joining
    this.emit('cluster-join', { targetAddress });
    
    return true;
  }

  /**
   * Get cluster status
   */
  getClusterStatus() {
    const leaderInfo = this.election.getLeader();
    
    return {
      nodeId: this.nodeId,
      nodes: this.nodes.length + 1, // +1 for self
      discoveredNodes: this.nodes,
      leader: leaderInfo.leaderId,
      isLeader: leaderInfo.isLeader,
      term: leaderInfo.term,
      state: leaderInfo.state,
      replicationFactor: this.replicationFactor,
      gossipStatus: this.gossip.getSyncStatus()
    };
  }

  /**
   * Get replication targets for a key
   */
  getReplicationTargets(key) {
    if (this.nodes.length === 0) {
      return []; // No other nodes
    }

    // Simple hash-based replication
    const hash = this.simpleHash(key);
    const targets = [];
    const sortedNodes = [...this.nodes].sort((a, b) => a.nodeId.localeCompare(b.nodeId));
    
    for (let i = 0; i < this.replicationFactor && i < sortedNodes.length; i++) {
      const index = (hash + i) % sortedNodes.length;
      targets.push(sortedNodes[index]);
    }

    return targets;
  }

  simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash);
  }

  /**
   * Stop cluster manager
   */
  async stop() {
    if (this.discovery) {
      await this.discovery.stop();
    }

    if (this.election) {
      this.election.stop();
    }

    if (this.gossip) {
      this.gossip.stop();
    }

    if (this.clusterServer) {
      return new Promise((resolve) => {
        this.clusterServer.close(() => {
          resolve();
        });
      });
    }
  }
}

// Singleton instance
let clusterManagerInstance = null;

/**
 * Get or create cluster manager instance
 */
export function getClusterManager() {
  return clusterManagerInstance;
}

/**
 * Initialize cluster manager
 */
export async function initializeCluster(config) {
  if (!clusterManagerInstance) {
    clusterManagerInstance = new ClusterManager(config);
    await clusterManagerInstance.initialize();
  }
  return clusterManagerInstance;
}

