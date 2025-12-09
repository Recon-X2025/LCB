import { EventEmitter } from 'events';

/**
 * Simple Raft-like Leader Election
 */
export class LeaderElection extends EventEmitter {
  constructor(nodeId, discoveredNodes = []) {
    super();
    this.nodeId = nodeId;
    this.discoveredNodes = discoveredNodes;
    this.currentLeader = null;
    this.term = 0;
    this.votedFor = null;
    this.state = 'follower'; // follower, candidate, leader
    this.electionTimer = null;
    this.heartbeatTimer = null;
    this.electionTimeout = 5000 + Math.random() * 5000; // 5-10 seconds
  }

  /**
   * Update discovered nodes list
   */
  updateNodes(nodes) {
    this.discoveredNodes = nodes.filter(n => n.nodeId !== this.nodeId);
    this.checkLeader();
  }

  /**
   * Start leader election process
   */
  start() {
    this.startElectionTimer();
  }

  startElectionTimer() {
    if (this.electionTimer) {
      clearTimeout(this.electionTimer);
    }

    // Only start election timer if we're a follower
    if (this.state === 'follower') {
      this.electionTimer = setTimeout(() => {
        this.startElection();
      }, this.electionTimeout);
    }
  }

  /**
   * Start election (become candidate)
   */
  startElection() {
    if (this.state === 'leader') {
      return; // Already leader
    }

    this.state = 'candidate';
    this.term++;
    this.votedFor = this.nodeId;
    
    console.log(`[Election] Node ${this.nodeId} starting election for term ${this.term}`);
    
    // Count votes (including self)
    let votes = 1;
    const totalNodes = this.discoveredNodes.length + 1; // +1 for self
    const majority = Math.floor(totalNodes / 2) + 1;

    // Request votes from other nodes
    // In a real implementation, this would be RPC calls
    // For simplicity, we use nodeId comparison for deterministic leader
    const allNodeIds = [this.nodeId, ...this.discoveredNodes.map(n => n.nodeId)].sort();
    const isLowestNodeId = allNodeIds[0] === this.nodeId;

    // Simple heuristic: lowest nodeId becomes leader (deterministic)
    if (isLowestNodeId && votes >= majority) {
      this.becomeLeader();
    } else {
      // Didn't win, become follower
      this.becomeFollower();
    }
  }

  /**
   * Become leader
   */
  becomeLeader() {
    if (this.state === 'leader') {
      return;
    }

    this.state = 'leader';
    this.currentLeader = this.nodeId;
    this.votedFor = null;
    
    console.log(`[Election] Node ${this.nodeId} became leader for term ${this.term}`);
    
    // Start sending heartbeats
    this.startHeartbeat();
    
    // Emit event
    this.emit('leader-elected', {
      leaderId: this.nodeId,
      term: this.term
    });
  }

  /**
   * Become follower
   */
  becomeFollower(leaderId = null) {
    this.state = 'follower';
    if (leaderId) {
      this.currentLeader = leaderId;
    }
    this.votedFor = null;
    
    // Stop heartbeat if we were leader
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    
    // Restart election timer
    this.startElectionTimer();
  }

  /**
   * Start sending heartbeats (as leader)
   */
  startHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
    }

    this.heartbeatTimer = setInterval(() => {
      this.sendHeartbeat();
    }, 2000); // Send heartbeat every 2 seconds

    // Send initial heartbeat
    this.sendHeartbeat();
  }

  sendHeartbeat() {
    this.emit('heartbeat', {
      leaderId: this.nodeId,
      term: this.term,
      timestamp: Date.now()
    });
  }

  /**
   * Receive heartbeat from leader
   */
  receiveHeartbeat(leaderId, term) {
    if (term >= this.term) {
      this.term = term;
      this.becomeFollower(leaderId);
      this.startElectionTimer(); // Reset election timer
    }
  }

  /**
   * Check if we should become leader (simple deterministic check)
   */
  checkLeader() {
    if (this.state === 'leader') {
      return; // Already leader
    }

    const allNodeIds = [this.nodeId, ...this.discoveredNodes.map(n => n.nodeId)].sort();
    const isLowestNodeId = allNodeIds[0] === this.nodeId;
    const totalNodes = allNodeIds.length;
    const majority = Math.floor(totalNodes / 2) + 1;

    // If we're the only node or lowest nodeId with majority, become leader
    if (totalNodes === 1 || (isLowestNodeId && totalNodes >= majority)) {
      this.becomeLeader();
    }
  }

  /**
   * Get current leader info
   */
  getLeader() {
    return {
      leaderId: this.currentLeader,
      term: this.term,
      isLeader: this.currentLeader === this.nodeId,
      state: this.state
    };
  }

  /**
   * Stop leader election
   */
  stop() {
    if (this.electionTimer) {
      clearTimeout(this.electionTimer);
      this.electionTimer = null;
    }

    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    this.becomeFollower();
  }
}

