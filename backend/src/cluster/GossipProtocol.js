import { EventEmitter } from 'events';

/**
 * Gossip Protocol for Metadata Synchronization
 */
export class GossipProtocol extends EventEmitter {
  constructor(nodeId, config = {}) {
    super();
    this.nodeId = nodeId;
    this.gossipInterval = config.gossipInterval || 5000; // 5 seconds
    this.metadata = new Map(); // key -> { value, version, timestamp, nodeId }
    this.vectorClock = new Map(); // nodeId -> version
    this.gossipTimer = null;
    this.isRunning = false;
  }

  /**
   * Start gossip protocol
   */
  start() {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;
    this.vectorClock.set(this.nodeId, 0);

    // Start periodic gossip
    this.gossipTimer = setInterval(() => {
      this.gossip();
    }, this.gossipInterval);

    console.log('✓ Gossip protocol started');
  }

  /**
   * Put metadata (local write)
   */
  put(key, value) {
    const currentVersion = this.vectorClock.get(this.nodeId) || 0;
    const newVersion = currentVersion + 1;
    
    this.vectorClock.set(this.nodeId, newVersion);
    
    this.metadata.set(key, {
      value,
      version: newVersion,
      timestamp: Date.now(),
      nodeId: this.nodeId
    });

    // Emit event for replication
    this.emit('metadata-updated', { key, value, version: newVersion });
    
    return newVersion;
  }

  /**
   * Get metadata
   */
  get(key) {
    const entry = this.metadata.get(key);
    return entry ? entry.value : null;
  }

  /**
   * Get all metadata
   */
  getAll() {
    const result = {};
    for (const [key, entry] of this.metadata.entries()) {
      result[key] = entry.value;
    }
    return result;
  }

  /**
   * Merge metadata from another node (gossip receive)
   */
  mergeMetadata(remoteMetadata, remoteVectorClock, remoteNodeId) {
    let updated = false;

    // Update vector clock
    const remoteVersion = remoteVectorClock.get(remoteNodeId) || 0;
    const localVersion = this.vectorClock.get(remoteNodeId) || 0;
    
    if (remoteVersion > localVersion) {
      this.vectorClock.set(remoteNodeId, remoteVersion);
    }

    // Merge metadata entries
    for (const [key, remoteEntry] of Object.entries(remoteMetadata)) {
      const localEntry = this.metadata.get(key);

      if (!localEntry) {
        // New entry
        this.metadata.set(key, {
          value: remoteEntry.value,
          version: remoteEntry.version,
          timestamp: remoteEntry.timestamp,
          nodeId: remoteEntry.nodeId
        });
        updated = true;
      } else {
        // Conflict resolution: use higher version or newer timestamp
        const shouldUpdate = 
          remoteEntry.version > localEntry.version ||
          (remoteEntry.version === localEntry.version && 
           remoteEntry.timestamp > localEntry.timestamp);

        if (shouldUpdate) {
          this.metadata.set(key, {
            value: remoteEntry.value,
            version: remoteEntry.version,
            timestamp: remoteEntry.timestamp,
            nodeId: remoteEntry.nodeId
          });
          updated = true;
        }
      }
    }

    if (updated) {
      this.emit('metadata-synced', { fromNode: remoteNodeId });
    }

    return updated;
  }

  /**
   * Prepare gossip message
   */
  prepareGossipMessage() {
    const metadataObj = {};
    for (const [key, entry] of this.metadata.entries()) {
      metadataObj[key] = {
        value: entry.value,
        version: entry.version,
        timestamp: entry.timestamp,
        nodeId: entry.nodeId
      };
    }

    const vectorClockObj = {};
    for (const [nodeId, version] of this.vectorClock.entries()) {
      vectorClockObj[nodeId] = version;
    }

    return {
      nodeId: this.nodeId,
      metadata: metadataObj,
      vectorClock: vectorClockObj,
      timestamp: Date.now()
    };
  }

  /**
   * Process gossip message from another node
   */
  processGossipMessage(message) {
    return this.mergeMetadata(
      message.metadata,
      new Map(Object.entries(message.vectorClock)),
      message.nodeId
    );
  }

  /**
   * Gossip to other nodes (called periodically)
   */
  gossip() {
    const message = this.prepareGossipMessage();
    this.emit('gossip-send', message);
  }

  /**
   * Get sync status
   */
  getSyncStatus() {
    return {
      metadataCount: this.metadata.size,
      vectorClock: Object.fromEntries(this.vectorClock),
      nodeId: this.nodeId
    };
  }

  /**
   * Stop gossip protocol
   */
  stop() {
    this.isRunning = false;
    
    if (this.gossipTimer) {
      clearInterval(this.gossipTimer);
      this.gossipTimer = null;
    }
  }
}

