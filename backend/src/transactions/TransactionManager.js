/**
 * Distributed Transaction Manager
 * Supports 2PC and Saga patterns
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import crypto from 'crypto';

export class TransactionManager extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.activeTransactions = new Map(); // txId -> transaction state
    this.participants = new Map(); // txId -> [participants]
    this.compensations = new Map(); // txId -> [compensation functions]
    this.coordinator = null;
    this.isCoordinator = false;
    this.clusterManager = null;
    this.initialized = false;
  }

  /**
   * Initialize transaction manager
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Check if cluster is enabled
    try {
      const config = await this.storageManager.get('config') || {};
      if (config.cluster?.enabled) {
        const { getClusterManager } = await import('../cluster/ClusterManager.js');
        this.clusterManager = getClusterManager();
        
        // Coordinator is the cluster leader
        this.isCoordinator = this.clusterManager?.isLeader || false;
        this.coordinator = this.clusterManager?.leader || 'local';

        // Listen to leader changes
        if (this.clusterManager) {
          this.clusterManager.on('leader-changed', ({ leaderId, isLeader }) => {
            this.isCoordinator = isLeader;
            this.coordinator = leaderId;
            this.emit('coordinator-changed', { coordinator: leaderId, isCoordinator: isLeader });
          });
        }
      } else {
        // No cluster, this node is coordinator
        this.isCoordinator = true;
        this.coordinator = 'local';
      }
    } catch (err) {
      console.warn('Cluster not available, running in standalone mode:', err.message);
      this.isCoordinator = true;
      this.coordinator = 'local';
    }

    // Load active transactions from storage
    await this.loadActiveTransactions();

    this.initialized = true;
    console.log('✓ Transaction manager initialized');
  }

  /**
   * Begin a new transaction
   */
  async begin(options = {}) {
    await this.initialize();

    const {
      timeout = 30000, // 30 seconds default
      isolation = 'read-committed', // read-uncommitted, read-committed, repeatable-read, serializable
      mode = '2pc' // '2pc' or 'saga'
    } = options;

    const txId = this.generateTransactionId();
    const transaction = {
      id: txId,
      status: 'active',
      mode,
      isolation,
      timeout,
      startedAt: Date.now(),
      participants: [],
      operations: [],
      compensations: [],
      locks: new Map() // key -> lock info
    };

    this.activeTransactions.set(txId, transaction);
    await this.saveTransaction(transaction);

    // Set timeout
    const timeoutId = setTimeout(() => {
      this.abort(txId).catch(err => {
        console.error(`Transaction ${txId} timeout:`, err);
      });
    }, timeout);

    transaction.timeoutId = timeoutId;

    this.emit('transaction-begun', { txId });

    return { txId, transaction };
  }

  /**
   * Add participant to transaction
   */
  async addParticipant(txId, participant) {
    await this.initialize();

    const transaction = this.activeTransactions.get(txId);
    if (!transaction) {
      throw new Error(`Transaction ${txId} not found`);
    }

    if (transaction.status !== 'active') {
      throw new Error(`Transaction ${txId} is not active`);
    }

    participant.id = participant.id || `participant-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    participant.status = 'prepared';
    participant.vote = null;

    transaction.participants.push(participant);
    await this.saveTransaction(transaction);

    this.emit('participant-added', { txId, participant });

    return participant;
  }

  /**
   * Add operation to transaction
   */
  async addOperation(txId, operation) {
    await this.initialize();

    const transaction = this.activeTransactions.get(txId);
    if (!transaction) {
      throw new Error(`Transaction ${txId} not found`);
    }

    if (transaction.status !== 'active') {
      throw new Error(`Transaction ${txId} is not active`);
    }

    operation.id = operation.id || `op-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    operation.status = 'pending';
    operation.timestamp = Date.now();

    transaction.operations.push(operation);
    await this.saveTransaction(transaction);

    this.emit('operation-added', { txId, operation });

    return operation;
  }

  /**
   * Add compensation function (for Saga)
   */
  async addCompensation(txId, compensation) {
    await this.initialize();

    const transaction = this.activeTransactions.get(txId);
    if (!transaction) {
      throw new Error(`Transaction ${txId} not found`);
    }

    if (transaction.mode !== 'saga') {
      throw new Error('Compensations only supported in Saga mode');
    }

    compensation.id = compensation.id || `comp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    compensation.status = 'pending';

    transaction.compensations.push(compensation);
    await this.saveTransaction(transaction);

    this.emit('compensation-added', { txId, compensation });

    return compensation;
  }

  /**
   * Commit transaction (2PC)
   */
  async commit(txId) {
    await this.initialize();

    const transaction = this.activeTransactions.get(txId);
    if (!transaction) {
      throw new Error(`Transaction ${txId} not found`);
    }

    if (transaction.status !== 'active') {
      throw new Error(`Transaction ${txId} is not active (status: ${transaction.status})`);
    }

    // Clear timeout
    if (transaction.timeoutId) {
      clearTimeout(transaction.timeoutId);
    }

    if (transaction.mode === '2pc') {
      return await this.commit2PC(txId, transaction);
    } else if (transaction.mode === 'saga') {
      return await this.commitSaga(txId, transaction);
    } else {
      throw new Error(`Unknown transaction mode: ${transaction.mode}`);
    }
  }

  /**
   * Commit using Two-Phase Commit
   */
  async commit2PC(txId, transaction) {
    transaction.status = 'committing';
    await this.saveTransaction(transaction);

    // Phase 1: Prepare (vote)
    const votes = [];
    for (const participant of transaction.participants) {
      try {
        const vote = await this.prepareParticipant(participant);
        participant.vote = vote;
        participant.status = vote === 'commit' ? 'prepared' : 'aborted';
        votes.push(vote);
      } catch (err) {
        console.error(`Participant ${participant.id} prepare failed:`, err);
        participant.vote = 'abort';
        participant.status = 'aborted';
        votes.push('abort');
      }
    }

    // Check if all voted commit
    const allCommit = votes.every(v => v === 'commit');

    if (!allCommit) {
      // Abort transaction
      transaction.status = 'aborting';
      await this.saveTransaction(transaction);

      // Phase 2: Abort all participants
      for (const participant of transaction.participants) {
        if (participant.status === 'prepared') {
          try {
            await this.abortParticipant(participant);
          } catch (err) {
            console.error(`Participant ${participant.id} abort failed:`, err);
          }
        }
      }

      transaction.status = 'aborted';
      await this.saveTransaction(transaction);
      this.activeTransactions.delete(txId);

      this.emit('transaction-aborted', { txId, reason: 'vote-failed' });

      throw new Error('Transaction commit failed: not all participants voted commit');
    }

    // Phase 2: Commit
    transaction.status = 'committing-phase2';
    await this.saveTransaction(transaction);

    for (const participant of transaction.participants) {
      try {
        await this.commitParticipant(participant);
        participant.status = 'committed';
      } catch (err) {
        console.error(`Participant ${participant.id} commit failed:`, err);
        participant.status = 'failed';
        // Continue with other participants (best effort)
      }
    }

    // Execute operations
    for (const operation of transaction.operations) {
      try {
        await this.executeOperation(operation);
        operation.status = 'committed';
      } catch (err) {
        console.error(`Operation ${operation.id} execution failed:`, err);
        operation.status = 'failed';
      }
    }

    transaction.status = 'committed';
    await this.saveTransaction(transaction);
    this.activeTransactions.delete(txId);

    this.emit('transaction-committed', { txId });

    return { success: true, txId };
  }

  /**
   * Commit using Saga pattern
   */
  async commitSaga(txId, transaction) {
    transaction.status = 'committing';
    await this.saveTransaction(transaction);

    const executedOperations = [];
    const executedCompensations = [];

    try {
      // Execute operations in order
      for (const operation of transaction.operations) {
        try {
          await this.executeOperation(operation);
          operation.status = 'committed';
          executedOperations.push(operation);
        } catch (err) {
          console.error(`Operation ${operation.id} execution failed:`, err);
          operation.status = 'failed';

          // Execute compensations in reverse order
          for (let i = executedOperations.length - 1; i >= 0; i--) {
            const executedOp = executedOperations[i];
            const compensation = transaction.compensations.find(c => c.operationId === executedOp.id);
            
            if (compensation) {
              try {
                await this.executeCompensation(compensation);
                compensation.status = 'executed';
                executedCompensations.push(compensation);
              } catch (compErr) {
                console.error(`Compensation ${compensation.id} execution failed:`, compErr);
                compensation.status = 'failed';
              }
            }
          }

          transaction.status = 'compensated';
          await this.saveTransaction(transaction);
          this.activeTransactions.delete(txId);

          this.emit('transaction-compensated', { txId, failedOperation: operation.id });

          throw new Error(`Saga transaction failed at operation ${operation.id}: ${err.message}`);
        }
      }

      // All operations succeeded
      transaction.status = 'committed';
      await this.saveTransaction(transaction);
      this.activeTransactions.delete(txId);

      this.emit('transaction-committed', { txId });

      return { success: true, txId };
    } catch (err) {
      // Compensation already handled above
      throw err;
    }
  }

  /**
   * Abort transaction
   */
  async abort(txId) {
    await this.initialize();

    const transaction = this.activeTransactions.get(txId);
    if (!transaction) {
      throw new Error(`Transaction ${txId} not found`);
    }

    // Clear timeout
    if (transaction.timeoutId) {
      clearTimeout(transaction.timeoutId);
    }

    if (transaction.status === 'committed' || transaction.status === 'aborted') {
      return { success: true, txId, status: transaction.status };
    }

    transaction.status = 'aborting';
    await this.saveTransaction(transaction);

    if (transaction.mode === '2pc') {
      // Abort all prepared participants
      for (const participant of transaction.participants) {
        if (participant.status === 'prepared') {
          try {
            await this.abortParticipant(participant);
          } catch (err) {
            console.error(`Participant ${participant.id} abort failed:`, err);
          }
        }
      }
    } else if (transaction.mode === 'saga') {
      // Execute compensations in reverse order
      const executedOps = transaction.operations.filter(op => op.status === 'committed');
      for (let i = executedOps.length - 1; i >= 0; i--) {
        const executedOp = executedOps[i];
        const compensation = transaction.compensations.find(c => c.operationId === executedOp.id);
        
        if (compensation) {
          try {
            await this.executeCompensation(compensation);
            compensation.status = 'executed';
          } catch (err) {
            console.error(`Compensation ${compensation.id} execution failed:`, err);
            compensation.status = 'failed';
          }
        }
      }
    }

    transaction.status = 'aborted';
    await this.saveTransaction(transaction);
    this.activeTransactions.delete(txId);

    this.emit('transaction-aborted', { txId, reason: 'manual' });

    return { success: true, txId, status: 'aborted' };
  }

  /**
   * Prepare participant (Phase 1 of 2PC)
   */
  async prepareParticipant(participant) {
    if (participant.prepare) {
      // Custom prepare function
      return await participant.prepare();
    } else if (participant.endpoint) {
      // Remote participant
      const response = await fetch(`${participant.endpoint}/prepare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId: participant.id })
      });
      const result = await response.json();
      return result.vote || 'commit';
    } else {
      // Default: vote commit
      return 'commit';
    }
  }

  /**
   * Commit participant (Phase 2 of 2PC)
   */
  async commitParticipant(participant) {
    if (participant.commit) {
      // Custom commit function
      await participant.commit();
    } else if (participant.endpoint) {
      // Remote participant
      await fetch(`${participant.endpoint}/commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId: participant.id })
      });
    }
  }

  /**
   * Abort participant
   */
  async abortParticipant(participant) {
    if (participant.abort) {
      // Custom abort function
      await participant.abort();
    } else if (participant.endpoint) {
      // Remote participant
      await fetch(`${participant.endpoint}/abort`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId: participant.id })
      });
    }
  }

  /**
   * Execute operation
   */
  async executeOperation(operation) {
    if (operation.execute) {
      // Custom execute function
      return await operation.execute();
    } else if (operation.type === 'put') {
      // Storage put operation
      await this.storageManager.put(operation.key, operation.value);
    } else if (operation.type === 'delete') {
      // Storage delete operation
      await this.storageManager.delete(operation.key);
    } else if (operation.type === 'custom') {
      // Custom operation type
      if (operation.handler) {
        return await operation.handler();
      }
    }
  }

  /**
   * Execute compensation
   */
  async executeCompensation(compensation) {
    if (compensation.execute) {
      // Custom compensation function
      return await compensation.execute();
    } else if (compensation.handler) {
      // Handler function
      return await compensation.handler();
    }
  }

  /**
   * Get transaction status
   */
  async getTransaction(txId) {
    await this.initialize();

    const transaction = this.activeTransactions.get(txId);
    if (transaction) {
      return {
        ...transaction,
        locks: undefined, // Don't expose internal locks
        timeoutId: undefined
      };
    }

    // Try to load from storage
    const stored = await this.storageManager.get(`tx:${txId}`);
    return stored;
  }

  /**
   * Generate transaction ID
   */
  generateTransactionId() {
    return `tx-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
  }

  /**
   * Save transaction to storage
   */
  async saveTransaction(transaction) {
    const txData = {
      ...transaction,
      locks: undefined, // Don't persist locks
      timeoutId: undefined
    };
    await this.storageManager.put(`tx:${transaction.id}`, txData);
  }

  /**
   * Load active transactions from storage
   */
  async loadActiveTransactions() {
    try {
      // This would load from storage - simplified for now
      // In production, would scan for tx:* keys
    } catch (err) {
      console.warn('Failed to load active transactions:', err.message);
    }
  }
}

// Singleton instance
let transactionManagerInstance = null;

export function getTransactionManager() {
  if (!transactionManagerInstance) {
    transactionManagerInstance = new TransactionManager();
  }
  return transactionManagerInstance;
}

