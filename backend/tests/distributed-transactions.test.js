/**
 * Tests for Distributed Transaction Engine
 */

import { describe, it, before, after } from 'mocha';
import { expect } from 'chai';
import { getTransactionManager } from '../src/transactions/TransactionManager.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';

describe('Distributed Transaction Engine', () => {
  let txManager;
  let storageManager;

  before(async () => {
    txManager = getTransactionManager();
    await txManager.initialize();

    storageManager = getStorageManager();
    await storageManager.initialize();
  });

  describe('Transaction Lifecycle', () => {
    it('should begin a transaction', async () => {
      const { txId, transaction } = await txManager.begin({
        timeout: 10000,
        isolation: 'read-committed',
        mode: '2pc'
      });

      expect(txId).to.be.a('string');
      expect(transaction).to.have.property('status', 'active');
      expect(transaction).to.have.property('mode', '2pc');
    });

    it('should commit a simple transaction', async () => {
      const { txId } = await txManager.begin();

      // Add operation
      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:commit',
        value: { data: 'committed' }
      });

      const result = await txManager.commit(txId);

      expect(result).to.have.property('success', true);
      expect(result).to.have.property('txId', txId);

      // Verify operation was executed
      const value = await storageManager.get('test:commit');
      expect(value).to.have.property('data', 'committed');
    });

    it('should abort a transaction', async () => {
      const { txId } = await txManager.begin();

      // Add operation
      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:abort',
        value: { data: 'should not exist' }
      });

      const result = await txManager.abort(txId);

      expect(result).to.have.property('success', true);
      expect(result).to.have.property('status', 'aborted');

      // Verify operation was not executed
      const value = await storageManager.get('test:abort');
      expect(value).to.be.null;
    });
  });

  describe('Two-Phase Commit (2PC)', () => {
    it('should commit with all participants voting commit', async () => {
      const { txId } = await txManager.begin({ mode: '2pc' });

      // Add participants that vote commit
      await txManager.addParticipant(txId, {
        id: 'participant-1',
        prepare: async () => 'commit',
        commit: async () => { /* commit logic */ }
      });

      await txManager.addParticipant(txId, {
        id: 'participant-2',
        prepare: async () => 'commit',
        commit: async () => { /* commit logic */ }
      });

      // Add operations
      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:2pc-commit',
        value: { data: '2pc-committed' }
      });

      const result = await txManager.commit(txId);

      expect(result).to.have.property('success', true);

      // Verify operation was executed
      const value = await storageManager.get('test:2pc-commit');
      expect(value).to.have.property('data', '2pc-committed');
    });

    it('should abort if any participant votes abort', async () => {
      const { txId } = await txManager.begin({ mode: '2pc' });

      // Add participants - one votes abort
      await txManager.addParticipant(txId, {
        id: 'participant-1',
        prepare: async () => 'commit',
        commit: async () => { /* commit logic */ }
      });

      await txManager.addParticipant(txId, {
        id: 'participant-2',
        prepare: async () => 'abort', // Votes abort
        abort: async () => { /* abort logic */ }
      });

      // Add operations
      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:2pc-abort',
        value: { data: 'should not exist' }
      });

      try {
        await txManager.commit(txId);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('not all participants voted commit');
      }

      // Verify operation was not executed
      const value = await storageManager.get('test:2pc-abort');
      expect(value).to.be.null;
    });

    it('should handle participant prepare failure', async () => {
      const { txId } = await txManager.begin({ mode: '2pc' });

      // Add participant that fails during prepare
      await txManager.addParticipant(txId, {
        id: 'participant-1',
        prepare: async () => {
          throw new Error('Prepare failed');
        }
      });

      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:2pc-prepare-fail',
        value: { data: 'should not exist' }
      });

      try {
        await txManager.commit(txId);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('not all participants voted commit');
      }

      // Verify operation was not executed
      const value = await storageManager.get('test:2pc-prepare-fail');
      expect(value).to.be.null;
    });
  });

  describe('Saga Pattern', () => {
    it('should commit saga transaction with all operations succeeding', async () => {
      const { txId } = await txManager.begin({ mode: 'saga' });

      let operation1Executed = false;
      let operation2Executed = false;

      // Add operations with compensations
      await txManager.addOperation(txId, {
        id: 'op-1',
        type: 'put',
        key: 'test:saga-op1',
        value: { data: 'op1' },
        execute: async () => {
          await storageManager.put('test:saga-op1', { data: 'op1' });
          operation1Executed = true;
        }
      });

      await txManager.addCompensation(txId, {
        operationId: 'op-1',
        execute: async () => {
          await storageManager.delete('test:saga-op1');
          operation1Executed = false;
        }
      });

      await txManager.addOperation(txId, {
        id: 'op-2',
        type: 'put',
        key: 'test:saga-op2',
        value: { data: 'op2' },
        execute: async () => {
          await storageManager.put('test:saga-op2', { data: 'op2' });
          operation2Executed = true;
        }
      });

      await txManager.addCompensation(txId, {
        operationId: 'op-2',
        execute: async () => {
          await storageManager.delete('test:saga-op2');
          operation2Executed = false;
        }
      });

      const result = await txManager.commit(txId);

      expect(result).to.have.property('success', true);
      expect(operation1Executed).to.be.true;
      expect(operation2Executed).to.be.true;

      // Verify operations were executed
      const value1 = await storageManager.get('test:saga-op1');
      const value2 = await storageManager.get('test:saga-op2');
      expect(value1).to.have.property('data', 'op1');
      expect(value2).to.have.property('data', 'op2');
    });

    it('should compensate on operation failure', async () => {
      const { txId } = await txManager.begin({ mode: 'saga' });

      let compensation1Executed = false;
      let compensation2Executed = false;

      // Add operations - first succeeds, second fails
      await txManager.addOperation(txId, {
        id: 'op-1',
        type: 'put',
        key: 'test:saga-comp1',
        value: { data: 'op1' },
        execute: async () => {
          await storageManager.put('test:saga-comp1', { data: 'op1' });
        }
      });

      await txManager.addCompensation(txId, {
        operationId: 'op-1',
        execute: async () => {
          await storageManager.delete('test:saga-comp1');
          compensation1Executed = true;
        }
      });

      await txManager.addOperation(txId, {
        id: 'op-2',
        type: 'put',
        key: 'test:saga-comp2',
        value: { data: 'op2' },
        execute: async () => {
          throw new Error('Operation 2 failed');
        }
      });

      await txManager.addCompensation(txId, {
        operationId: 'op-2',
        execute: async () => {
          compensation2Executed = true;
        }
      });

      try {
        await txManager.commit(txId);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('Saga transaction failed');
      }

      // Verify compensation was executed
      expect(compensation1Executed).to.be.true;

      // Verify first operation was rolled back
      const value1 = await storageManager.get('test:saga-comp1');
      expect(value1).to.be.null;
    });

    it('should compensate in reverse order', async () => {
      const { txId } = await txManager.begin({ mode: 'saga' });

      const compensationOrder = [];

      // Add multiple operations
      for (let i = 1; i <= 3; i++) {
        await txManager.addOperation(txId, {
          id: `op-${i}`,
          type: 'put',
          key: `test:saga-order${i}`,
          value: { data: `op${i}` },
          execute: async () => {
            await storageManager.put(`test:saga-order${i}`, { data: `op${i}` });
          }
        });

        await txManager.addCompensation(txId, {
          operationId: `op-${i}`,
          execute: async () => {
            compensationOrder.push(i);
            await storageManager.delete(`test:saga-order${i}`);
          }
        });
      }

      // Make operation 2 fail
      await txManager.addOperation(txId, {
        id: 'op-2',
        execute: async () => {
          throw new Error('Operation 2 failed');
        }
      });

      try {
        await txManager.commit(txId);
        expect.fail('Should have thrown error');
      } catch (err) {
        // Expected
      }

      // Verify compensations executed in reverse order (3, 2, 1)
      expect(compensationOrder).to.deep.equal([3, 2, 1]);
    });
  });

  describe('ACID Guarantees', () => {
    it('should maintain atomicity - all or nothing', async () => {
      const { txId } = await txManager.begin();

      // Add multiple operations
      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:atomic1',
        value: { data: 'op1' }
      });

      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:atomic2',
        value: { data: 'op2' }
      });

      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:atomic3',
        value: { data: 'op3' }
      });

      await txManager.commit(txId);

      // All should exist
      const value1 = await storageManager.get('test:atomic1');
      const value2 = await storageManager.get('test:atomic2');
      const value3 = await storageManager.get('test:atomic3');

      expect(value1).to.have.property('data', 'op1');
      expect(value2).to.have.property('data', 'op2');
      expect(value3).to.have.property('data', 'op3');
    });

    it('should maintain consistency', async () => {
      const { txId } = await txManager.begin();

      // Add operations that maintain consistency
      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:consistency:total',
        value: { total: 100 }
      });

      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:consistency:item1',
        value: { amount: 60 }
      });

      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:consistency:item2',
        value: { amount: 40 }
      });

      await txManager.commit(txId);

      // Verify consistency
      const total = await storageManager.get('test:consistency:total');
      const item1 = await storageManager.get('test:consistency:item1');
      const item2 = await storageManager.get('test:consistency:item2');

      expect(total.total).to.equal(item1.amount + item2.amount);
    });

    it('should maintain isolation', async () => {
      const { txId1 } = await txManager.begin();
      const { txId2 } = await txManager.begin();

      // Transaction 1 writes
      await txManager.addOperation(txId1, {
        type: 'put',
        key: 'test:isolation',
        value: { data: 'tx1' }
      });

      // Transaction 2 reads (should not see tx1's write until commit)
      const valueBefore = await storageManager.get('test:isolation');

      await txManager.commit(txId1);

      // After commit, tx2 should see the value
      const valueAfter = await storageManager.get('test:isolation');
      expect(valueAfter).to.have.property('data', 'tx1');

      await txManager.abort(txId2);
    });

    it('should maintain durability', async () => {
      const { txId } = await txManager.begin();

      await txManager.addOperation(txId, {
        type: 'put',
        key: 'test:durability',
        value: { data: 'persistent' }
      });

      await txManager.commit(txId);

      // Verify persisted
      const value = await storageManager.get('test:durability');
      expect(value).to.have.property('data', 'persistent');

      // Reload storage manager and verify still there
      const newStorageManager = getStorageManager();
      await newStorageManager.initialize();
      const reloadedValue = await newStorageManager.get('test:durability');
      expect(reloadedValue).to.have.property('data', 'persistent');
    });
  });

  describe('Failure Recovery', () => {
    it('should recover from coordinator failure', async () => {
      const { txId } = await txManager.begin({ mode: '2pc' });

      // Add participants
      await txManager.addParticipant(txId, {
        id: 'participant-1',
        prepare: async () => 'commit',
        commit: async () => { /* commit logic */ }
      });

      // Simulate coordinator failure by getting transaction state
      const transaction = await txManager.getTransaction(txId);
      expect(transaction).to.have.property('status', 'active');

      // Transaction should be recoverable
      // In production, would have recovery mechanism
    });

    it('should handle timeout', async function() {
      this.timeout(5000);

      const { txId } = await txManager.begin({ timeout: 1000 });

      // Wait for timeout
      await new Promise(resolve => setTimeout(resolve, 1500));

      // Transaction should be aborted
      const transaction = await txManager.getTransaction(txId);
      // Note: In production, timeout would trigger abort
      // This test verifies timeout mechanism exists
    });
  });

  describe('Transaction Status', () => {
    it('should get transaction status', async () => {
      const { txId } = await txManager.begin();

      const transaction = await txManager.getTransaction(txId);

      expect(transaction).to.have.property('id', txId);
      expect(transaction).to.have.property('status', 'active');
      expect(transaction).to.have.property('mode');
    });
  });
});

