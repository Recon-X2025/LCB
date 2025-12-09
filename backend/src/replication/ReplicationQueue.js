/**
 * Replication Queue - Append-only log for cross-node replication
 */

import { mkdir, appendFile, readFile, writeFile, readdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import crypto from 'crypto';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { EventEmitter } from 'events';

export class ReplicationQueue extends EventEmitter {
  constructor() {
    super();
    this.replicationPath = './data/replication';
    this.logFile = join(this.replicationPath, 'replication.log');
    this.metadataFile = join(this.replicationPath, 'metadata.json');
    this.storageManager = null;
    this.pendingReplications = new Map(); // operationId -> { operation, timestamp, retries, acked }
    this.sequenceNumber = 0;
    this.metadata = {
      lastSequence: 0,
      lastAckedSequence: 0,
      pendingOperations: []
    };
  }

  /**
   * Initialize replication queue
   */
  async initialize() {
    await mkdir(this.replicationPath, { recursive: true });
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Load metadata
    if (existsSync(this.metadataFile)) {
      try {
        this.metadata = JSON.parse(await readFile(this.metadataFile, 'utf-8'));
        this.sequenceNumber = this.metadata.lastSequence || 0;
        
        // Restore pending operations
        for (const op of this.metadata.pendingOperations || []) {
          this.pendingReplications.set(op.operationId, op);
        }
      } catch (err) {
        console.warn('Failed to load replication metadata:', err.message);
      }
    }

    console.log('✓ Replication queue initialized');
  }

  /**
   * Append operation to replication log
   */
  async append(operation) {
    const operationId = `op-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    this.sequenceNumber++;

    const logEntry = {
      sequence: this.sequenceNumber,
      operationId,
      timestamp: Date.now(),
      operation: {
        type: operation.type, // 'put', 'delete', 'update'
        key: operation.key,
        value: operation.value,
        namespace: operation.namespace || 'default'
      }
    };

    // Write to append-only log
    const logLine = JSON.stringify(logEntry) + '\n';
    await appendFile(this.logFile, logLine, 'utf-8');

    // Store in pending replications
    const pendingOp = {
      ...logEntry,
      retries: 0,
      acked: false,
      ackedBy: []
    };
    this.pendingReplications.set(operationId, pendingOp);
    this.metadata.pendingOperations.push(pendingOp);

    // Update metadata
    this.metadata.lastSequence = this.sequenceNumber;
    await this.saveMetadata();

    // Emit event
    this.emit('operation-appended', logEntry);

    return operationId;
  }

  /**
   * Acknowledge operation
   */
  async acknowledge(operationId, nodeId) {
    const pendingOp = this.pendingReplications.get(operationId);
    if (!pendingOp) {
      return { success: false, error: 'Operation not found' };
    }

    // Mark as acked by this node
    if (!pendingOp.ackedBy.includes(nodeId)) {
      pendingOp.ackedBy.push(nodeId);
    }

    // Check if all nodes have acked (for multi-node replication)
    // For now, we'll mark as acked if at least one node acked
    if (pendingOp.ackedBy.length > 0 && !pendingOp.acked) {
      pendingOp.acked = true;
      this.metadata.lastAckedSequence = Math.max(
        this.metadata.lastAckedSequence,
        pendingOp.sequence
      );

      // Remove from pending if acked
      this.pendingReplications.delete(operationId);
      this.metadata.pendingOperations = this.metadata.pendingOperations.filter(
        op => op.operationId !== operationId
      );

      await this.saveMetadata();
      this.emit('operation-acked', { operationId, nodeId });
    }

    return { success: true, operationId, acked: pendingOp.acked };
  }

  /**
   * Get pending operations
   */
  getPendingOperations(nodeId = null) {
    if (nodeId) {
      // Return operations not yet acked by this node
      return Array.from(this.pendingReplications.values()).filter(
        op => !op.ackedBy.includes(nodeId)
      );
    }
    return Array.from(this.pendingReplications.values());
  }

  /**
   * Get operations since sequence number
   */
  async getOperationsSince(sequence) {
    if (!existsSync(this.logFile)) {
      return [];
    }

    const logContent = await readFile(this.logFile, 'utf-8');
    const lines = logContent.split('\n').filter(Boolean);
    const operations = [];

    for (const line of lines) {
      try {
        const entry = JSON.parse(line);
        if (entry.sequence > sequence) {
          operations.push(entry);
        }
      } catch (err) {
        console.warn('Failed to parse log entry:', err);
      }
    }

    return operations;
  }

  /**
   * Save metadata
   */
  async saveMetadata() {
    await writeFile(this.metadataFile, JSON.stringify(this.metadata, null, 2), 'utf-8');
  }

  /**
   * Get replication status
   */
  getStatus() {
    return {
      lastSequence: this.metadata.lastSequence,
      lastAckedSequence: this.metadata.lastAckedSequence,
      pendingCount: this.pendingReplications.size,
      pendingOperations: Array.from(this.pendingReplications.values()).map(op => ({
        operationId: op.operationId,
        sequence: op.sequence,
        timestamp: op.timestamp,
        retries: op.retries,
        acked: op.acked,
        ackedBy: op.ackedBy
      }))
    };
  }

  /**
   * Replay log from sequence
   */
  async replayLog(fromSequence = 0, handler = null) {
    if (!existsSync(this.logFile)) {
      return { replayed: 0, errors: [] };
    }

    const logContent = await readFile(this.logFile, 'utf-8');
    const lines = logContent.split('\n').filter(Boolean);
    const results = {
      replayed: 0,
      errors: []
    };

    for (const line of lines) {
      try {
        const entry = JSON.parse(line);
        if (entry.sequence > fromSequence) {
          if (handler) {
            try {
              await handler(entry.operation);
              results.replayed++;
            } catch (err) {
              results.errors.push({
                sequence: entry.sequence,
                operationId: entry.operationId,
                error: err.message
              });
            }
          } else {
            // Default handler: apply to storage
            try {
              if (entry.operation.type === 'put') {
                await this.storageManager.put(entry.operation.key, entry.operation.value);
              } else if (entry.operation.type === 'delete') {
                await this.storageManager.delete(entry.operation.key);
              }
              results.replayed++;
            } catch (err) {
              results.errors.push({
                sequence: entry.sequence,
                operationId: entry.operationId,
                error: err.message
              });
            }
          }
        }
      } catch (err) {
        results.errors.push({
          line,
          error: err.message
        });
      }
    }

    return results;
  }

  /**
   * Reconcile state with another node
   */
  async reconcileState(otherNodeSequence, otherNodeOperations) {
    const localSequence = this.metadata.lastSequence;
    const results = {
      reconciled: 0,
      conflicts: [],
      applied: []
    };

    // If other node is ahead, apply missing operations
    if (otherNodeSequence > localSequence) {
      for (const op of otherNodeOperations) {
        if (op.sequence > localSequence) {
          try {
            // Apply operation
            if (op.operation.type === 'put') {
              await this.storageManager.put(op.operation.key, op.operation.value);
            } else if (op.operation.type === 'delete') {
              await this.storageManager.delete(op.operation.key);
            }

            // Append to log
            await this.append(op.operation);
            results.applied.push(op.operationId);
            results.reconciled++;
          } catch (err) {
            results.conflicts.push({
              operationId: op.operationId,
              error: err.message
            });
          }
        }
      }
    }

    return results;
  }

  /**
   * Cleanup old acked operations
   */
  async cleanup(maxAge = 7 * 24 * 60 * 60 * 1000) { // Default: 7 days
    const now = Date.now();
    const toRemove = [];

    for (const [operationId, op] of this.pendingReplications.entries()) {
      if (op.acked && (now - op.timestamp) > maxAge) {
        toRemove.push(operationId);
      }
    }

    for (const operationId of toRemove) {
      this.pendingReplications.delete(operationId);
      this.metadata.pendingOperations = this.metadata.pendingOperations.filter(
        op => op.operationId !== operationId
      );
    }

    if (toRemove.length > 0) {
      await this.saveMetadata();
    }

    return { removed: toRemove.length };
  }
}

// Singleton instance
let replicationQueueInstance = null;

/**
 * Get replication queue instance
 */
export function getReplicationQueue() {
  if (!replicationQueueInstance) {
    replicationQueueInstance = new ReplicationQueue();
  }
  return replicationQueueInstance;
}

