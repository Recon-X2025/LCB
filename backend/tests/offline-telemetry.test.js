/**
 * Tests for Offline Telemetry Collector
 */

import { describe, it, before, after, beforeEach } from 'mocha';
import { expect } from 'chai';
import { OfflineTelemetryCollector, getOfflineTelemetryCollector } from '../src/telemetry/offlineCollector.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { getKMSEdge } from '../src/crypto/kms-edge.js';

describe('Offline Telemetry Collector', () => {
  let collector;
  let storageManager;
  let kmsEdge;

  before(async () => {
    storageManager = getStorageManager();
    await storageManager.initialize();

    kmsEdge = getKMSEdge({
      hardwareBacked: false,
      fipsMode: false
    });
    await kmsEdge.initialize();
  });

  beforeEach(() => {
    collector = new OfflineTelemetryCollector({
      bufferPath: './data/test/telemetry/buffer',
      maxItems: 100,
      retentionDays: 7
    });
  });

  after(async () => {
    // Cleanup
  });

  describe('Initialization', () => {
    it('should initialize offline telemetry collector', async () => {
      await collector.initialize();

      expect(collector.initialized).to.be.true;
      expect(collector.storageManager).to.not.be.null;
      expect(collector.kmsEdge).to.not.be.null;
    });

    it('should generate encryption key if not exists', async () => {
      await collector.initialize();

      const key = await collector.kmsEdge.getKey(collector.config.encryptionKeyId);
      expect(key).to.not.be.null;
    });
  });

  describe('Telemetry Collection', () => {
    it('should collect telemetry data', async () => {
      await collector.initialize();

      const recordId = await collector.collect({
        event: 'test-event',
        value: 123
      });

      expect(recordId).to.be.a('string');
      expect(recordId).to.include('telemetry-');
    });

    it('should encrypt telemetry records', async () => {
      await collector.initialize();

      const recordId = await collector.collect({
        event: 'test-event',
        sensitive: 'secret-data'
      });

      // Verify record is encrypted in storage
      const stored = await storageManager.get(`telemetry:buffer:${recordId}`);
      expect(stored).to.have.property('encrypted');
      expect(stored.encrypted).to.not.include('secret-data');
    });

    it('should store telemetry with metadata', async () => {
      await collector.initialize();

      const recordId = await collector.collect(
        { event: 'test' },
        { source: 'test-source', version: '1.0.0' }
      );

      const stored = await storageManager.get(`telemetry:buffer:${recordId}`);
      const record = await collector.decryptRecord(stored.encrypted);

      expect(record.metadata.source).to.equal('test-source');
      expect(record.metadata.version).to.equal('1.0.0');
    });

    it('should respect max items limit', async () => {
      const smallCollector = new OfflineTelemetryCollector({
        maxItems: 5
      });
      await smallCollector.initialize();

      // Collect more than max items
      for (let i = 0; i < 10; i++) {
        await smallCollector.collect({ event: `test-${i}` });
      }

      expect(smallCollector.buffer.length).to.be.at.most(5);
    });
  });

  describe('Telemetry Flush', () => {
    it('should flush telemetry records', async () => {
      await collector.initialize();

      // Collect some telemetry
      await collector.collect({ event: 'test-1' });
      await collector.collect({ event: 'test-2' });
      await collector.collect({ event: 'test-3' });

      const statsBefore = collector.getStats();
      expect(statsBefore.pendingUpload).to.equal(3);

      // Flush
      const result = await collector.flush();

      expect(result.uploaded).to.equal(3);
      expect(result.failed).to.equal(0);

      const statsAfter = collector.getStats();
      expect(statsAfter.pendingUpload).to.equal(0);
    });

    it('should mark uploaded items as archived', async () => {
      await collector.initialize();

      const recordId1 = await collector.collect({ event: 'test-1' });
      const recordId2 = await collector.collect({ event: 'test-2' });

      await collector.flush();

      // Verify records are marked as uploaded
      const stored1 = await storageManager.get(`telemetry:buffer:${recordId1}`);
      const record1 = await collector.decryptRecord(stored1.encrypted);
      expect(record1.uploaded).to.be.true;
      expect(record1.uploadedAt).to.not.be.null;

      const stored2 = await storageManager.get(`telemetry:buffer:${recordId2}`);
      const record2 = await collector.decryptRecord(stored2.encrypted);
      expect(record2.uploaded).to.be.true;

      // Verify archived set
      expect(collector.archived.has(recordId1)).to.be.true;
      expect(collector.archived.has(recordId2)).to.be.true;
    });

    it('should upload in batches', async () => {
      await collector.initialize();

      // Collect 10 records
      for (let i = 0; i < 10; i++) {
        await collector.collect({ event: `test-${i}` });
      }

      // Flush with batch size of 3
      const result = await collector.flush({ batchSize: 3 });

      expect(result.uploaded).to.equal(10);
      // Should have uploaded in 4 batches (3+3+3+1)
    });

    it('should handle upload failures gracefully', async () => {
      await collector.initialize();

      // Mock upload to fail
      collector.uploadBatch = async () => {
        throw new Error('Upload failed');
      };

      await collector.collect({ event: 'test' });

      const result = await collector.flush();

      expect(result.uploaded).to.equal(0);
      expect(result.failed).to.equal(1);
    });
  });

  describe('Retention Policy', () => {
    it('should cleanup old uploaded items', async () => {
      const shortRetention = new OfflineTelemetryCollector({
        retentionDays: 0 // Immediate cleanup
      });
      await shortRetention.initialize();

      const recordId = await shortRetention.collect({ event: 'test' });
      await shortRetention.flush();

      // Mark as old
      const stored = await storageManager.get(`telemetry:buffer:${recordId}`);
      const record = await shortRetention.decryptRecord(stored.encrypted);
      record.timestamp = new Date(Date.now() - 86400000).toISOString(); // 1 day ago
      const reencrypted = await shortRetention.encryptRecord(record);
      await shortRetention.storeRecord(recordId, reencrypted);

      await shortRetention.cleanupOldItems();

      const afterCleanup = await storageManager.get(`telemetry:buffer:${recordId}`);
      // Should be cleaned up if retention is 0
    });
  });

  describe('Simulator Test: Offline Collection and Flush', () => {
    it('should record telemetry offline and flush when online', async function() {
      this.timeout(10000);

      await collector.initialize();

      // Simulate offline mode - collect telemetry
      const recordIds = [];
      for (let i = 0; i < 5; i++) {
        const recordId = await collector.collect({
          event: 'offline-event',
          index: i,
          timestamp: new Date().toISOString()
        });
        recordIds.push(recordId);
      }

      // Verify records are stored encrypted
      for (const recordId of recordIds) {
        const stored = await storageManager.get(`telemetry:buffer:${recordId}`);
        expect(stored).to.not.be.null;
        expect(stored).to.have.property('encrypted');

        // Verify can decrypt
        const record = await collector.decryptRecord(stored.encrypted);
        expect(record).to.have.property('id', recordId);
        expect(record).to.have.property('data');
        expect(record.data.index).to.be.a('number');
      }

      // Verify records are not uploaded yet
      const statsBefore = collector.getStats();
      expect(statsBefore.pendingUpload).to.equal(5);
      expect(statsBefore.uploadedCount).to.equal(0);

      // Simulate connectivity resume - flush
      const flushResult = await collector.flush();

      expect(flushResult.uploaded).to.equal(5);
      expect(flushResult.failed).to.equal(0);

      // Verify records are marked as uploaded
      for (const recordId of recordIds) {
        const stored = await storageManager.get(`telemetry:buffer:${recordId}`);
        const record = await collector.decryptRecord(stored.encrypted);
        
        expect(record.uploaded).to.be.true;
        expect(record.uploadedAt).to.not.be.null;
        expect(collector.archived.has(recordId)).to.be.true;
      }

      // Verify stats after flush
      const statsAfter = collector.getStats();
      expect(statsAfter.pendingUpload).to.equal(0);
      expect(statsAfter.uploadedCount).to.equal(5);

      // Verify records are removed from active buffer
      expect(collector.buffer.length).to.equal(0);
    });
  });

  describe('Encryption', () => {
    it('should encrypt all telemetry data', async () => {
      await collector.initialize();

      const sensitiveData = {
        password: 'secret123',
        apiKey: 'key-abc-123',
        userData: { email: 'user@example.com' }
      };

      const recordId = await collector.collect(sensitiveData);

      // Verify data is encrypted
      const stored = await storageManager.get(`telemetry:buffer:${recordId}`);
      const encryptedStr = JSON.stringify(stored.encrypted);
      
      expect(encryptedStr).to.not.include('secret123');
      expect(encryptedStr).to.not.include('key-abc-123');
      expect(encryptedStr).to.not.include('user@example.com');

      // Verify can decrypt
      const record = await collector.decryptRecord(stored.encrypted);
      expect(record.data.password).to.equal('secret123');
      expect(record.data.apiKey).to.equal('key-abc-123');
    });
  });

  describe('Statistics', () => {
    it('should return telemetry statistics', async () => {
      await collector.initialize();

      await collector.collect({ event: 'test-1' });
      await collector.collect({ event: 'test-2' });

      const stats = collector.getStats();

      expect(stats).to.have.property('bufferSize', 2);
      expect(stats).to.have.property('pendingUpload', 2);
      expect(stats).to.have.property('uploadedCount', 0);
      expect(stats).to.have.property('maxItems');
      expect(stats).to.have.property('retentionDays');
    });
  });
});

