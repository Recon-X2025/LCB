import { getStorageManager } from '../../src/core/storage/StorageManager.js';
import { authMiddleware, requirePermission } from '../../src/auth/AuthMiddleware.js';
import { writeFile, readFile, mkdir, unlink } from 'fs/promises';
import { join, dirname } from 'path';
import { existsSync } from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let storage = null;
let filesBasePath = null;
let fastifyInstance = null;

function toPublicMetadata(metadata) {
  const result = { ...metadata };
  delete result.path;
  return result;
}

function isSafeName(value) {
  return typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 255 &&
    value !== '.' &&
    value !== '..' &&
    !value.includes('/') &&
    !value.includes('\\') &&
    !value.includes('\0') &&
    !/[<>:"|?*\x00-\x1F]/.test(value) &&
    !value.endsWith('.') &&
    !value.endsWith(' ');
}

/**
 * Register API routes for file-storage service
 */
export function registerRoutes(fastify) {
  fastifyInstance = fastify;
  
  // Upload a file
  fastify.post('/api/file-storage/upload', { preHandler: [authMiddleware, requirePermission('file-storage', 'create')] }, async (request, reply) => {
    const body = request.body ?? {};
    const { filename, content } = body;
    const metadata = body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)
      ? body.metadata
      : {};
    
    if (!isSafeName(filename) || typeof content !== 'string' || content.length === 0) {
      return reply.code(400).send({
        error: 'filename and content are required'
      });
    }
    
    try {
      // Save file content
      const filePath = join(filesBasePath, filename);
      await writeFile(filePath, content, 'utf-8');
      
      // Save metadata
      const fileMetadata = {
        ...metadata,
        filename,
        size: content.length,
        uploadedAt: new Date().toISOString()
      };
      
      await storage.set(`file:${filename}`, fileMetadata);
      
      return {
        filename,
        metadata: fileMetadata,
        message: 'File uploaded successfully'
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Download a file
  fastify.get('/api/file-storage/:filename', { preHandler: [authMiddleware, requirePermission('file-storage', 'get')] }, async (request, reply) => {
    const { filename } = request.params;
    if (!isSafeName(filename)) {
      return reply.code(400).send({ error: 'Invalid filename' });
    }
    
    try {
      const metadata = await storage.get(`file:${filename}`);
      
      if (!metadata) {
        return reply.code(404).send({
          error: 'File not found'
        });
      }
      
      const filePath = join(filesBasePath, filename);
      
      if (!existsSync(filePath)) {
        return reply.code(404).send({
          error: 'File content not found'
        });
      }
      
      const content = await readFile(filePath, 'utf-8');
      
      const publicMetadata = toPublicMetadata(metadata);
      return {
        filename,
        content,
        metadata: publicMetadata
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get file metadata
  fastify.get('/api/file-storage/:filename/metadata', { preHandler: [authMiddleware, requirePermission('file-storage', 'get')] }, async (request, reply) => {
    const { filename } = request.params;
    if (!isSafeName(filename)) {
      return reply.code(400).send({ error: 'Invalid filename' });
    }
    
    try {
      const metadata = await storage.get(`file:${filename}`);
      
      if (!metadata) {
        return reply.code(404).send({
          error: 'File not found'
        });
      }
      
      const { path: internalPath, ...publicMetadata } = metadata;
      return { filename, metadata: publicMetadata };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Delete a file
  fastify.delete('/api/file-storage/:filename', { preHandler: [authMiddleware, requirePermission('file-storage', 'delete')] }, async (request, reply) => {
    const { filename } = request.params;
    if (!isSafeName(filename)) {
      return reply.code(400).send({ error: 'Invalid filename' });
    }
    
    try {
      const metadata = await storage.get(`file:${filename}`);
      
      if (!metadata) {
        return reply.code(404).send({
          error: 'File not found'
        });
      }
      
      // Delete file content
      const filePath = join(filesBasePath, filename);
      if (existsSync(filePath)) {
        await unlink(filePath);
      }
      
      // Delete metadata
      await storage.delete(`file:${filename}`);
      
      return {
        filename,
        message: 'File deleted successfully'
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // List all files
  fastify.get('/api/file-storage', { preHandler: [authMiddleware, requirePermission('file-storage', 'get')] }, async (request, reply) => {
    try {
      const keys = await storage.list('file:');
      const files = [];
      for (const key of keys) {
        const metadata = await storage.get(key);
        if (metadata) {
          files.push(toPublicMetadata(metadata));
        }
      }
      return { files };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Bucket management endpoints (S3-like)
  // Create bucket
  fastify.post('/api/file-storage/buckets', { preHandler: [authMiddleware, requirePermission('file-storage', 'create')] }, async (request, reply) => {
    const { name } = request.body;
    
    if (!isSafeName(name)) {
      return reply.code(400).send({
        error: 'name is required'
      });
    }
    
    try {
      const bucketKey = `bucket:${name}`;
      const existing = await storage.get(bucketKey);
      
      if (existing) {
        return reply.code(409).send({
          error: 'Bucket already exists'
        });
      }
      
      const bucketPath = join(filesBasePath, 'buckets', name);
      if (!existsSync(bucketPath)) {
        await mkdir(bucketPath, { recursive: true });
      }
      
      const bucketMetadata = {
        name,
        createdAt: new Date().toISOString(),
        fileCount: 0
      };
      
      await storage.set(bucketKey, bucketMetadata);
      
      // Add to bucket list
      const bucketListKey = 'bucket-list';
      let bucketList = await storage.get(bucketListKey) || [];
      if (!bucketList.includes(name)) {
        bucketList.push(name);
        await storage.set(bucketListKey, bucketList);
      }
      
      return {
        bucket: bucketMetadata,
        message: 'Bucket created successfully'
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // List buckets
  fastify.get('/api/file-storage/buckets', { preHandler: [authMiddleware, requirePermission('file-storage', 'get')] }, async (request, reply) => {
    try {
      // Store bucket list separately for easy retrieval
      const bucketListKey = 'bucket-list';
      let bucketList = await storage.get(bucketListKey) || [];
      
      // Fetch bucket metadata for each bucket
      const buckets = [];
      for (const bucketName of bucketList) {
        const bucketKey = `bucket:${bucketName}`;
        const bucket = await storage.get(bucketKey);
        if (bucket && isSafeName(bucketName)) {
          buckets.push(toPublicMetadata(bucket));
        }
      }
      
      return { buckets };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Upload file to bucket
  fastify.post('/api/file-storage/buckets/:bucketName/files', { preHandler: [authMiddleware, requirePermission('file-storage', 'create')] }, async (request, reply) => {
    const { bucketName } = request.params;
    const { fileName, content } = request.body;
    
    if (!isSafeName(bucketName) || !isSafeName(fileName) || typeof content !== 'string' || content.length === 0) {
      return reply.code(400).send({
        error: 'fileName and content are required'
      });
    }
    
    try {
      const bucketKey = `bucket:${bucketName}`;
      const bucket = await storage.get(bucketKey);
      
      if (!bucket) {
        return reply.code(404).send({
          error: 'Bucket not found'
        });
      }
      
      const bucketPath = join(filesBasePath, 'buckets', bucketName);
      const filePath = join(bucketPath, fileName);
      const fileContent = Buffer.from(content, 'base64');
      
      await writeFile(filePath, fileContent);
      
      const fileMetadata = {
        fileName,
        bucket: bucketName,
        size: fileContent.length,
        uploadedAt: new Date().toISOString()
      };
      
      await storage.set(`bucket-file:${bucketName}:${fileName}`, fileMetadata);
      
      // Update bucket file count
      bucket.fileCount = (bucket.fileCount || 0) + 1;
      await storage.set(bucketKey, bucket);
      
      return {
        file: fileMetadata,
        message: 'File uploaded successfully'
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Download file from bucket
  fastify.get('/api/file-storage/buckets/:bucketName/files/:fileName', { preHandler: [authMiddleware, requirePermission('file-storage', 'get')] }, async (request, reply) => {
    const { bucketName, fileName } = request.params;
    if (!isSafeName(bucketName) || !isSafeName(fileName)) {
      return reply.code(400).send({ error: 'Invalid bucket or filename' });
    }
    
    try {
      const bucketKey = `bucket:${bucketName}`;
      const bucket = await storage.get(bucketKey);
      
      if (!bucket) {
        return reply.code(404).send({
          error: 'Bucket not found'
        });
      }
      
      const fileKey = `bucket-file:${bucketName}:${fileName}`;
      const fileMetadata = await storage.get(fileKey);
      
      if (!fileMetadata) {
        return reply.code(404).send({
          error: 'File not found'
        });
      }
      
      const bucketPath = join(filesBasePath, 'buckets', bucketName);
      const filePath = join(bucketPath, fileName);
      if (!existsSync(filePath)) {
        return reply.code(404).send({
          error: 'File content not found'
        });
      }
      
      const fileContent = await readFile(filePath);
      
      const publicMetadata = toPublicMetadata(fileMetadata);
      return {
        fileName,
        bucket: bucketName,
        content: fileContent.toString('base64'),
        metadata: publicMetadata
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
}

/**
 * Start the file-storage service
 */
export async function start() {
  console.log('🚀 Starting File Storage service...');
  
  // Initialize storage
  const storageManager = getStorageManager();
  storage = {
    get: storageManager.get.bind(storageManager),
    set: storageManager.put.bind(storageManager),
    delete: storageManager.delete.bind(storageManager),
    list: storageManager.list.bind(storageManager)
  };
  
  // Initialize files directory
  filesBasePath = join(__dirname, '../../../data/files');
  if (!existsSync(filesBasePath)) {
    await mkdir(filesBasePath, { recursive: true });
  }
  
  // Initialize buckets directory
  const bucketsPath = join(filesBasePath, 'buckets');
  if (!existsSync(bucketsPath)) {
    await mkdir(bucketsPath, { recursive: true });
  }
  
  return {
    startedAt: new Date().toISOString(),
    status: 'running',
    storage: 'shared StorageManager',
  };
}

/**
 * Stop the file-storage service
 */
export async function stop(instance) {
  console.log('🛑 Stopping File Storage service...');
  
  storage = null;
  fastifyInstance = null;
  
  if (instance) {
    instance.status = 'stopped';
    instance.stoppedAt = new Date().toISOString();
  }
  
  console.log('✓ File Storage service stopped');
}

