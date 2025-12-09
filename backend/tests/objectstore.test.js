/**
 * Tests for Object Store
 */

import { describe, it, before, after } from 'mocha';
import { expect } from 'chai';
import { getObjectStore } from '../src/objectstore/ObjectStore.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { unlink, rmdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';

describe('Object Store', () => {
  let objectStore;
  let storageManager;
  const testBucket = 'test-bucket';
  const testObjectKey = 'test-object.txt';
  const testData = Buffer.from('Hello, World!', 'utf-8');

  before(async () => {
    objectStore = getObjectStore();
    await objectStore.initialize();

    storageManager = getStorageManager();
    await storageManager.initialize();
  });

  after(async () => {
    // Cleanup test bucket
    try {
      const bucketPath = join(objectStore.basePath, 'buckets', testBucket);
      if (existsSync(bucketPath)) {
        const { readdir, unlink: unlinkFile } = await import('fs/promises');
        const files = await readdir(bucketPath, { recursive: true, withFileTypes: true });
        
        for (const file of files) {
          if (file.isFile()) {
            await unlinkFile(join(bucketPath, file.name));
          }
        }
        
        await rmdir(bucketPath, { recursive: true });
      }
    } catch (err) {
      // Ignore cleanup errors
    }
  });

  describe('Bucket Operations', () => {
    it('should create a bucket', async () => {
      const bucket = await objectStore.createBucket(testBucket);

      expect(bucket).to.have.property('name', testBucket);
      expect(bucket).to.have.property('createdAt');
    });

    it('should reject invalid bucket names', async () => {
      try {
        await objectStore.createBucket('Invalid Bucket Name!');
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('Invalid bucket name');
      }
    });

    it('should reject duplicate bucket names', async () => {
      try {
        await objectStore.createBucket(testBucket);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('already exists');
      }
    });

    it('should list buckets', async () => {
      const buckets = await objectStore.listBuckets();

      expect(buckets).to.be.an('array');
      expect(buckets.length).to.be.greaterThan(0);
      expect(buckets.find(b => b.name === testBucket)).to.not.be.undefined;
    });

    it('should delete an empty bucket', async () => {
      // Create a temporary bucket
      const tempBucket = 'temp-bucket';
      await objectStore.createBucket(tempBucket);

      const result = await objectStore.deleteBucket(tempBucket);
      expect(result).to.have.property('success', true);
    });

    it('should reject deleting non-empty bucket', async () => {
      // Put an object first
      await objectStore.putObject(testBucket, 'test-key', testData);

      try {
        await objectStore.deleteBucket(testBucket);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('not empty');
      }

      // Clean up
      await objectStore.deleteObject(testBucket, 'test-key');
    });
  });

  describe('Object Operations', () => {
    it('should put an object', async () => {
      const result = await objectStore.putObject(testBucket, testObjectKey, testData);

      expect(result).to.have.property('etag');
      expect(result).to.have.property('size', testData.length);
    });

    it('should get an object', async () => {
      const { data, metadata } = await objectStore.getObject(testBucket, testObjectKey);

      expect(data).to.be.instanceOf(Buffer);
      expect(data.toString('utf-8')).to.equal('Hello, World!');
      expect(metadata).to.have.property('bucket', testBucket);
      expect(metadata).to.have.property('key', testObjectKey);
    });

    it('should delete an object', async () => {
      const result = await objectStore.deleteObject(testBucket, testObjectKey);

      expect(result).to.have.property('success', true);

      // Verify object is deleted
      try {
        await objectStore.getObject(testBucket, testObjectKey);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('not found');
      }
    });

    it('should list objects', async () => {
      // Put multiple objects
      await objectStore.putObject(testBucket, 'obj1.txt', Buffer.from('Object 1'));
      await objectStore.putObject(testBucket, 'obj2.txt', Buffer.from('Object 2'));
      await objectStore.putObject(testBucket, 'folder/obj3.txt', Buffer.from('Object 3'));

      const result = await objectStore.listObjects(testBucket);

      expect(result).to.have.property('objects');
      expect(result.objects).to.be.an('array');
      expect(result.objects.length).to.be.greaterThanOrEqual(3);

      // Clean up
      await objectStore.deleteObject(testBucket, 'obj1.txt');
      await objectStore.deleteObject(testBucket, 'obj2.txt');
      await objectStore.deleteObject(testBucket, 'folder/obj3.txt');
    });

    it('should filter objects by prefix', async () => {
      await objectStore.putObject(testBucket, 'prefix1/obj.txt', Buffer.from('Test'));
      await objectStore.putObject(testBucket, 'prefix2/obj.txt', Buffer.from('Test'));

      const result = await objectStore.listObjects(testBucket, { prefix: 'prefix1/' });

      expect(result.objects).to.be.an('array');
      expect(result.objects.every(obj => obj.key.startsWith('prefix1/'))).to.be.true;

      // Clean up
      await objectStore.deleteObject(testBucket, 'prefix1/obj.txt');
      await objectStore.deleteObject(testBucket, 'prefix2/obj.txt');
    });
  });

  describe('Encryption', () => {
    it('should encrypt objects at rest', async () => {
      const testKey = 'encrypted-object.txt';
      await objectStore.putObject(testBucket, testKey, testData);

      // Check if encryption is enabled
      const metadata = await storageManager.get(`object:${testBucket}:${testKey}`);
      expect(metadata).to.have.property('encrypted', objectStore.encryptionEnabled);

      // Get object should decrypt automatically
      const { data } = await objectStore.getObject(testBucket, testKey);
      expect(data.toString('utf-8')).to.equal('Hello, World!');

      // Clean up
      await objectStore.deleteObject(testBucket, testKey);
    });

    it('should decrypt objects correctly', async () => {
      const testKey = 'decrypt-test.txt';
      const originalData = Buffer.from('Test encryption/decryption', 'utf-8');

      await objectStore.putObject(testBucket, testKey, originalData);

      const { data } = await objectStore.getObject(testBucket, testKey);
      expect(data.toString('utf-8')).to.equal(originalData.toString('utf-8'));

      // Clean up
      await objectStore.deleteObject(testBucket, testKey);
    });
  });

  describe('Multipart Upload', () => {
    it('should initiate multipart upload', async () => {
      const result = await objectStore.initiateMultipartUpload(
        testBucket,
        'multipart-object.txt'
      );

      expect(result).to.have.property('uploadId');
      expect(result.uploadId).to.be.a('string');
    });

    it('should upload parts', async () => {
      const { uploadId } = await objectStore.initiateMultipartUpload(
        testBucket,
        'multipart-object.txt'
      );

      const part1 = Buffer.from('Part 1', 'utf-8');
      const part2 = Buffer.from('Part 2', 'utf-8');
      const part3 = Buffer.from('Part 3', 'utf-8');

      const result1 = await objectStore.uploadPart(testBucket, 'multipart-object.txt', uploadId, 1, part1);
      const result2 = await objectStore.uploadPart(testBucket, 'multipart-object.txt', uploadId, 2, part2);
      const result3 = await objectStore.uploadPart(testBucket, 'multipart-object.txt', uploadId, 3, part3);

      expect(result1).to.have.property('etag');
      expect(result2).to.have.property('etag');
      expect(result3).to.have.property('etag');
    });

    it('should complete multipart upload', async () => {
      const { uploadId } = await objectStore.initiateMultipartUpload(
        testBucket,
        'multipart-complete.txt'
      );

      const part1 = Buffer.from('Part 1', 'utf-8');
      const part2 = Buffer.from('Part 2', 'utf-8');

      const result1 = await objectStore.uploadPart(testBucket, 'multipart-complete.txt', uploadId, 1, part1);
      const result2 = await objectStore.uploadPart(testBucket, 'multipart-complete.txt', uploadId, 2, part2);

      const completeResult = await objectStore.completeMultipartUpload(
        testBucket,
        'multipart-complete.txt',
        uploadId,
        [
          { partNumber: 1, etag: result1.etag },
          { partNumber: 2, etag: result2.etag }
        ]
      );

      expect(completeResult).to.have.property('etag');
      expect(completeResult).to.have.property('size');

      // Verify object exists
      const { data } = await objectStore.getObject(testBucket, 'multipart-complete.txt');
      expect(data.toString('utf-8')).to.equal('Part 1Part 2');

      // Clean up
      await objectStore.deleteObject(testBucket, 'multipart-complete.txt');
    });

    it('should abort multipart upload', async () => {
      const { uploadId } = await objectStore.initiateMultipartUpload(
        testBucket,
        'multipart-abort.txt'
      );

      await objectStore.uploadPart(testBucket, 'multipart-abort.txt', uploadId, 1, Buffer.from('Part 1'));

      const result = await objectStore.abortMultipartUpload(
        testBucket,
        'multipart-abort.txt',
        uploadId
      );

      expect(result).to.have.property('success', true);

      // Verify upload is removed
      expect(objectStore.multipartUploads.has(uploadId)).to.be.false;
    });
  });

  describe('ETag Calculation', () => {
    it('should calculate correct ETag', async () => {
      const data = Buffer.from('Test data', 'utf-8');
      const etag = objectStore.calculateETag(data);

      expect(etag).to.be.a('string');
      expect(etag.length).to.equal(32); // MD5 hex length

      // Same data should produce same ETag
      const etag2 = objectStore.calculateETag(data);
      expect(etag).to.equal(etag2);
    });
  });

  describe('Bucket Name Validation', () => {
    it('should validate bucket names correctly', () => {
      expect(objectStore.isValidBucketName('valid-bucket-name')).to.be.true;
      expect(objectStore.isValidBucketName('bucket123')).to.be.true;
      expect(objectStore.isValidBucketName('ab')).to.be.false; // Too short
      expect(objectStore.isValidBucketName('a'.repeat(64))).to.be.false; // Too long
      expect(objectStore.isValidBucketName('Invalid Name!')).to.be.false; // Invalid chars
      expect(objectStore.isValidBucketName('-invalid')).to.be.false; // Starts with hyphen
      expect(objectStore.isValidBucketName('invalid-')).to.be.false; // Ends with hyphen
    });
  });
});

