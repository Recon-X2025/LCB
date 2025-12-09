/**
 * Object Store - S3-compatible distributed object storage
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { AESEncryption } from '../crypto/AESEncryption.js';
import { KeyStorage } from '../crypto/KeyStorage.js';
import { mkdir, writeFile, readFile, unlink, stat, readdir } from 'fs/promises';
import { join, dirname } from 'path';
import { existsSync } from 'fs';
import crypto from 'crypto';
import fetch from 'node-fetch';

export class ObjectStore extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.basePath = config.basePath || './data/objectstore';
    this.encryptionEnabled = config.encryptionEnabled !== false;
    this.encryption = null;
    this.clusterEnabled = false;
    this.clusterManager = null;
    this.multipartUploads = new Map(); // uploadId -> upload info
    this.initialized = false;
  }

  /**
   * Initialize object store
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Initialize encryption
    if (this.encryptionEnabled) {
      const keyStorage = new KeyStorage();
      await keyStorage.initialize();
      const encryptionKey = await keyStorage.getEncryptionKey('objectstore');
      this.encryption = new AESEncryption(encryptionKey);
    }

    // Check if cluster is enabled
    try {
      const config = await this.storageManager.get('config') || {};
      if (config.cluster?.enabled) {
        this.clusterEnabled = true;
        const { getClusterManager } = await import('../cluster/ClusterManager.js');
        this.clusterManager = getClusterManager();
      }
    } catch (err) {
      console.warn('Cluster not available:', err.message);
    }

    // Ensure base directory exists
    await mkdir(this.basePath, { recursive: true });
    await mkdir(join(this.basePath, 'buckets'), { recursive: true });
    await mkdir(join(this.basePath, 'multipart'), { recursive: true });

    // Load multipart uploads
    await this.loadMultipartUploads();

    this.initialized = true;
    console.log('✓ Object store initialized');
  }

  /**
   * Create a bucket
   */
  async createBucket(bucketName, options = {}) {
    await this.initialize();

    // Validate bucket name
    if (!this.isValidBucketName(bucketName)) {
      throw new Error('Invalid bucket name');
    }

    const bucketPath = join(this.basePath, 'buckets', bucketName);
    
    if (existsSync(bucketPath)) {
      throw new Error(`Bucket ${bucketName} already exists`);
    }

    await mkdir(bucketPath, { recursive: true });

    const bucketMetadata = {
      name: bucketName,
      createdAt: new Date().toISOString(),
      ...options
    };

    await this.storageManager.put(`bucket:${bucketName}`, bucketMetadata);

    // Replicate if cluster enabled
    if (this.clusterEnabled) {
      await this.replicateBucket(bucketName, bucketMetadata);
    }

    this.emit('bucket-created', { bucketName });

    return bucketMetadata;
  }

  /**
   * List buckets
   */
  async listBuckets() {
    await this.initialize();

    const buckets = [];
    const bucketKeys = await this.storageManager.list('bucket:');

    for (const key of bucketKeys) {
      const metadata = await this.storageManager.get(key);
      if (metadata) {
        buckets.push(metadata);
      }
    }

    return buckets;
  }

  /**
   * Delete bucket
   */
  async deleteBucket(bucketName) {
    await this.initialize();

    const bucketPath = join(this.basePath, 'buckets', bucketName);
    
    if (!existsSync(bucketPath)) {
      throw new Error(`Bucket ${bucketName} not found`);
    }

    // Check if bucket is empty
    const objects = await readdir(bucketPath);
    if (objects.length > 0) {
      throw new Error(`Bucket ${bucketName} is not empty`);
    }

    await unlink(bucketPath);
    await this.storageManager.delete(`bucket:${bucketName}`);

    // Replicate if cluster enabled
    if (this.clusterEnabled) {
      await this.replicateBucketDelete(bucketName);
    }

    this.emit('bucket-deleted', { bucketName });

    return { success: true };
  }

  /**
   * Put object
   */
  async putObject(bucketName, objectKey, data, options = {}) {
    await this.initialize();

    const bucketPath = join(this.basePath, 'buckets', bucketName);
    
    if (!existsSync(bucketPath)) {
      throw new Error(`Bucket ${bucketName} not found`);
    }

    // Ensure object key directory exists
    const objectPath = join(bucketPath, objectKey);
    await mkdir(dirname(objectPath), { recursive: true });

    // Convert data to buffer if needed
    let buffer;
    if (Buffer.isBuffer(data)) {
      buffer = data;
    } else if (typeof data === 'string') {
      buffer = Buffer.from(data, 'utf-8');
    } else {
      buffer = Buffer.from(JSON.stringify(data), 'utf-8');
    }

    // Encrypt if enabled
    let encryptedData = buffer;
    if (this.encryptionEnabled && this.encryption) {
      encryptedData = Buffer.from(this.encryption.encryptToString(buffer.toString('base64')));
    }

    // Write object
    await writeFile(objectPath, encryptedData);

    // Calculate metadata
    const etag = this.calculateETag(buffer);
    const objectMetadata = {
      bucket: bucketName,
      key: objectKey,
      size: buffer.length,
      encryptedSize: encryptedData.length,
      etag,
      contentType: options.contentType || 'application/octet-stream',
      createdAt: new Date().toISOString(),
      metadata: options.metadata || {},
      encrypted: this.encryptionEnabled
    };

    await this.storageManager.put(`object:${bucketName}:${objectKey}`, objectMetadata);

    // Replicate if cluster enabled
    if (this.clusterEnabled) {
      await this.replicateObject(bucketName, objectKey, encryptedData, objectMetadata);
    }

    this.emit('object-put', { bucketName, objectKey });

    return {
      etag,
      size: buffer.length
    };
  }

  /**
   * Get object
   */
  async getObject(bucketName, objectKey) {
    await this.initialize();

    const bucketPath = join(this.basePath, 'buckets', bucketName);
    const objectPath = join(bucketPath, objectKey);
    
    if (!existsSync(objectPath)) {
      // Try to get from replica if cluster enabled
      if (this.clusterEnabled) {
        return await this.getObjectFromReplica(bucketName, objectKey);
      }
      throw new Error(`Object ${objectKey} not found in bucket ${bucketName}`);
    }

    // Read encrypted data
    const encryptedData = await readFile(objectPath);

    // Decrypt if needed
    let data;
    const metadata = await this.storageManager.get(`object:${bucketName}:${objectKey}`);
    
    if (metadata?.encrypted && this.encryption) {
      const decrypted = this.encryption.decrypt(encryptedData.toString('utf-8'));
      data = Buffer.from(decrypted, 'base64');
    } else {
      data = encryptedData;
    }

    return {
      data,
      metadata: metadata || {}
    };
  }

  /**
   * Delete object
   */
  async deleteObject(bucketName, objectKey) {
    await this.initialize();

    const bucketPath = join(this.basePath, 'buckets', bucketName);
    const objectPath = join(bucketPath, objectKey);
    
    if (!existsSync(objectPath)) {
      throw new Error(`Object ${objectKey} not found in bucket ${bucketName}`);
    }

    await unlink(objectPath);
    await this.storageManager.delete(`object:${bucketName}:${objectKey}`);

    // Replicate if cluster enabled
    if (this.clusterEnabled) {
      await this.replicateObjectDelete(bucketName, objectKey);
    }

    this.emit('object-deleted', { bucketName, objectKey });

    return { success: true };
  }

  /**
   * List objects in bucket
   */
  async listObjects(bucketName, options = {}) {
    await this.initialize();

    const bucketPath = join(this.basePath, 'buckets', bucketName);
    
    if (!existsSync(bucketPath)) {
      throw new Error(`Bucket ${bucketName} not found`);
    }

    const prefix = options.prefix || '';
    const maxKeys = options.maxKeys || 1000;
    const objects = [];

    // Recursively list files
    const listFiles = async (dir, currentPrefix = '') => {
      const entries = await readdir(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = join(dir, entry.name);
        const key = currentPrefix ? `${currentPrefix}/${entry.name}` : entry.name;

        if (entry.isDirectory()) {
          await listFiles(fullPath, key);
        } else {
          if (!prefix || key.startsWith(prefix)) {
            const stats = await stat(fullPath);
            const metadata = await this.storageManager.get(`object:${bucketName}:${key}`) || {};
            
            objects.push({
              key,
              size: stats.size,
              lastModified: stats.mtime.toISOString(),
              etag: metadata.etag || this.calculateETagFromFile(fullPath),
              ...metadata
            });

            if (objects.length >= maxKeys) {
              return;
            }
          }
        }
      }
    };

    await listFiles(bucketPath);

    return {
      objects,
      isTruncated: objects.length >= maxKeys
    };
  }

  /**
   * Initiate multipart upload
   */
  async initiateMultipartUpload(bucketName, objectKey, options = {}) {
    await this.initialize();

    const uploadId = `upload-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    
    const uploadInfo = {
      uploadId,
      bucket: bucketName,
      key: objectKey,
      initiatedAt: new Date().toISOString(),
      parts: [],
      contentType: options.contentType || 'application/octet-stream',
      metadata: options.metadata || {}
    };

    this.multipartUploads.set(uploadId, uploadInfo);
    await this.saveMultipartUploads();

    return { uploadId };
  }

  /**
   * Upload part
   */
  async uploadPart(bucketName, objectKey, uploadId, partNumber, data) {
    await this.initialize();

    const uploadInfo = this.multipartUploads.get(uploadId);
    if (!uploadInfo) {
      throw new Error(`Multipart upload ${uploadId} not found`);
    }

    if (uploadInfo.bucket !== bucketName || uploadInfo.key !== objectKey) {
      throw new Error('Upload ID does not match bucket/key');
    }

    // Convert data to buffer
    let buffer;
    if (Buffer.isBuffer(data)) {
      buffer = data;
    } else if (typeof data === 'string') {
      buffer = Buffer.from(data, 'utf-8');
    } else {
      buffer = Buffer.from(JSON.stringify(data), 'utf-8');
    }

    // Encrypt if enabled
    let encryptedData = buffer;
    if (this.encryptionEnabled && this.encryption) {
      encryptedData = Buffer.from(this.encryption.encryptToString(buffer.toString('base64')));
    }

    // Save part
    const partPath = join(this.basePath, 'multipart', `${uploadId}-part-${partNumber}`);
    await writeFile(partPath, encryptedData);

    const etag = this.calculateETag(buffer);
    const partInfo = {
      partNumber,
      etag,
      size: buffer.length,
      encryptedSize: encryptedData.length
    };

    uploadInfo.parts.push(partInfo);
    await this.saveMultipartUploads();

    return { etag };
  }

  /**
   * Complete multipart upload
   */
  async completeMultipartUpload(bucketName, objectKey, uploadId, parts) {
    await this.initialize();

    const uploadInfo = this.multipartUploads.get(uploadId);
    if (!uploadInfo) {
      throw new Error(`Multipart upload ${uploadId} not found`);
    }

    if (uploadInfo.bucket !== bucketName || uploadInfo.key !== objectKey) {
      throw new Error('Upload ID does not match bucket/key');
    }

    // Sort parts by part number
    const sortedParts = parts.sort((a, b) => a.partNumber - b.partNumber);
    
    // Validate all parts exist
    for (const part of sortedParts) {
      const partInfo = uploadInfo.parts.find(p => p.partNumber === part.partNumber);
      if (!partInfo) {
        throw new Error(`Part ${part.partNumber} not found`);
      }
      if (partInfo.etag !== part.etag) {
        throw new Error(`Part ${part.partNumber} ETag mismatch`);
      }
    }

    // Combine parts
    const combinedParts = [];
    for (const part of sortedParts) {
      const partPath = join(this.basePath, 'multipart', `${uploadId}-part-${part.partNumber}`);
      const partData = await readFile(partPath);
      combinedParts.push(partData);
      
      // Clean up part file
      await unlink(partPath);
    }

    const combinedData = Buffer.concat(combinedParts);

    // Save as complete object
    const result = await this.putObject(bucketName, objectKey, combinedData, {
      contentType: uploadInfo.contentType,
      metadata: uploadInfo.metadata
    });

    // Clean up upload info
    this.multipartUploads.delete(uploadId);
    await this.saveMultipartUploads();

    return result;
  }

  /**
   * Abort multipart upload
   */
  async abortMultipartUpload(bucketName, objectKey, uploadId) {
    await this.initialize();

    const uploadInfo = this.multipartUploads.get(uploadId);
    if (!uploadInfo) {
      throw new Error(`Multipart upload ${uploadId} not found`);
    }

    // Delete all parts
    for (const part of uploadInfo.parts) {
      const partPath = join(this.basePath, 'multipart', `${uploadId}-part-${part.partNumber}`);
      if (existsSync(partPath)) {
        await unlink(partPath);
      }
    }

    // Remove upload info
    this.multipartUploads.delete(uploadId);
    await this.saveMultipartUploads();

    return { success: true };
  }

  /**
   * Calculate ETag
   */
  calculateETag(data) {
    const hash = crypto.createHash('md5');
    hash.update(data);
    return hash.digest('hex');
  }

  /**
   * Calculate ETag from file
   */
  async calculateETagFromFile(filePath) {
    const data = await readFile(filePath);
    return this.calculateETag(data);
  }

  /**
   * Validate bucket name
   */
  isValidBucketName(name) {
    if (!name || name.length < 3 || name.length > 63) {
      return false;
    }
    // Basic validation: lowercase alphanumeric and hyphens
    return /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(name);
  }

  /**
   * Replicate bucket to cluster
   */
  async replicateBucket(bucketName, metadata) {
    if (!this.clusterManager) return;

    try {
      const nodes = this.clusterManager.nodes || [];
      for (const node of nodes) {
        if (node.id === this.clusterManager.nodeId) continue;

        try {
          await fetch(`http://${node.address}/api/s3/buckets`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bucketName, metadata })
          });
        } catch (err) {
          console.warn(`Failed to replicate bucket to ${node.id}:`, err.message);
        }
      }
    } catch (err) {
      console.warn('Bucket replication failed:', err.message);
    }
  }

  /**
   * Replicate object to cluster
   */
  async replicateObject(bucketName, objectKey, data, metadata) {
    if (!this.clusterManager) return;

    try {
      const nodes = this.clusterManager.nodes || [];
      for (const node of nodes) {
        if (node.id === this.clusterManager.nodeId) continue;

        try {
          await fetch(`http://${node.address}/api/s3/objects/${bucketName}/${objectKey}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: data
          });
        } catch (err) {
          console.warn(`Failed to replicate object to ${node.id}:`, err.message);
        }
      }
    } catch (err) {
      console.warn('Object replication failed:', err.message);
    }
  }

  /**
   * Replicate bucket delete
   */
  async replicateBucketDelete(bucketName) {
    if (!this.clusterManager) return;

    try {
      const nodes = this.clusterManager.nodes || [];
      for (const node of nodes) {
        if (node.id === this.clusterManager.nodeId) continue;

        try {
          await fetch(`http://${node.address}/api/s3/buckets/${bucketName}`, {
            method: 'DELETE'
          });
        } catch (err) {
          console.warn(`Failed to replicate bucket delete to ${node.id}:`, err.message);
        }
      }
    } catch (err) {
      console.warn('Bucket delete replication failed:', err.message);
    }
  }

  /**
   * Replicate object delete
   */
  async replicateObjectDelete(bucketName, objectKey) {
    if (!this.clusterManager) return;

    try {
      const nodes = this.clusterManager.nodes || [];
      for (const node of nodes) {
        if (node.id === this.clusterManager.nodeId) continue;

        try {
          await fetch(`http://${node.address}/api/s3/objects/${bucketName}/${objectKey}`, {
            method: 'DELETE'
          });
        } catch (err) {
          console.warn(`Failed to replicate object delete to ${node.id}:`, err.message);
        }
      }
    } catch (err) {
      console.warn('Object delete replication failed:', err.message);
    }
  }

  /**
   * Get object from replica
   */
  async getObjectFromReplica(bucketName, objectKey) {
    if (!this.clusterManager) {
      throw new Error('Object not found');
    }

    const nodes = this.clusterManager.nodes || [];
    for (const node of nodes) {
      if (node.id === this.clusterManager.nodeId) continue;

      try {
        const response = await fetch(`http://${node.address}/api/s3/objects/${bucketName}/${objectKey}`);
        if (response.ok) {
          const arrayBuffer = await response.arrayBuffer();
          const data = Buffer.from(arrayBuffer);
          const metadata = await this.storageManager.get(`object:${bucketName}:${objectKey}`) || {};
          return { data, metadata };
        }
      } catch (err) {
        // Try next node
        continue;
      }
    }

    throw new Error(`Object ${objectKey} not found in bucket ${bucketName}`);
  }

  /**
   * Load multipart uploads
   */
  async loadMultipartUploads() {
    try {
      const uploads = await this.storageManager.get('objectstore:multipart-uploads') || {};
      for (const [uploadId, uploadInfo] of Object.entries(uploads)) {
        this.multipartUploads.set(uploadId, uploadInfo);
      }
    } catch (err) {
      console.warn('Failed to load multipart uploads:', err.message);
    }
  }

  /**
   * Save multipart uploads
   */
  async saveMultipartUploads() {
    const uploads = {};
    for (const [uploadId, uploadInfo] of this.multipartUploads.entries()) {
      uploads[uploadId] = uploadInfo;
    }
    await this.storageManager.put('objectstore:multipart-uploads', uploads);
  }
}

// Singleton instance
let objectStoreInstance = null;

export function getObjectStore() {
  if (!objectStoreInstance) {
    objectStoreInstance = new ObjectStore();
  }
  return objectStoreInstance;
}

