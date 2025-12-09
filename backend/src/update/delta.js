/**
 * Delta Update Engine - Offline-friendly delta patching mechanism
 * Creates and applies delta patches between release bundles
 */

import { readFile, writeFile, mkdir, stat } from 'fs/promises';
import { createReadStream, createWriteStream } from 'fs';
import { join, dirname, basename } from 'path';
import { existsSync } from 'fs';
import { createHash, createSign, createVerify } from 'crypto';
import { pipeline } from 'stream/promises';
import { createGzip, createGunzip } from 'zlib';
import archiver from 'archiver';
import { create } from 'archiver';
import { extract } from 'adm-zip';

export class DeltaEngine {
  constructor(config = {}) {
    this.config = {
      bundleExtension: config.bundleExtension || '.lcbundle',
      deltaExtension: config.deltaExtension || '.lcdelta',
      signatureAlgorithm: config.signatureAlgorithm || 'sha256',
      compressionLevel: config.compressionLevel || 6,
      chunkSize: config.chunkSize || 64 * 1024, // 64KB chunks
      ...config
    };
  }

  /**
   * Create delta patch between two bundles
   */
  async createDelta(oldBundlePath, newBundlePath, outputPath, options = {}) {
    if (!existsSync(oldBundlePath)) {
      throw new Error(`Old bundle not found: ${oldBundlePath}`);
    }
    if (!existsSync(newBundlePath)) {
      throw new Error(`New bundle not found: ${newBundlePath}`);
    }

    console.log(`Creating delta patch from ${basename(oldBundlePath)} to ${basename(newBundlePath)}...`);

    // Extract both bundles to temporary directories
    const tempDir = options.tempDir || join(process.cwd(), '.temp-delta');
    await mkdir(tempDir, { recursive: true });

    const oldExtractPath = join(tempDir, 'old');
    const newExtractPath = join(tempDir, 'new');

    try {
      // Extract bundles
      await this.extractBundle(oldBundlePath, oldExtractPath);
      await this.extractBundle(newBundlePath, newExtractPath);

      // Compute delta
      const delta = await this.computeDelta(oldExtractPath, newExtractPath);

      // Create delta manifest
      const manifest = {
        version: '1.0',
        oldVersion: await this.getBundleVersion(oldBundlePath),
        newVersion: await this.getBundleVersion(newBundlePath),
        timestamp: new Date().toISOString(),
        files: delta.files,
        operations: delta.operations,
        totalSize: delta.totalSize,
        compressedSize: 0
      };

      // Create delta bundle
      await this.createDeltaBundle(delta, manifest, outputPath, options);

      // Sign delta if private key provided
      if (options.privateKey) {
        const signature = await this.signDelta(outputPath, options.privateKey);
        manifest.signature = signature;
        
        // Update manifest in delta bundle
        await this.updateDeltaManifest(outputPath, manifest);
      }

      console.log(`✓ Delta patch created: ${outputPath}`);
      console.log(`  Size: ${(delta.totalSize / 1024 / 1024).toFixed(2)}MB`);
      console.log(`  Files changed: ${delta.files.length}`);

      return {
        deltaPath: outputPath,
        manifest,
        size: delta.totalSize
      };
    } finally {
      // Cleanup temp directories
      if (!options.keepTemp) {
        await this.cleanup(tempDir);
      }
    }
  }

  /**
   * Apply delta patch to current installation
   */
  async applyDelta(deltaPath, targetPath, options = {}) {
    if (!existsSync(deltaPath)) {
      throw new Error(`Delta patch not found: ${deltaPath}`);
    }

    console.log(`Applying delta patch: ${basename(deltaPath)}...`);

    // Verify signature if public key provided
    if (options.publicKey) {
      const isValid = await this.verifyDelta(deltaPath, options.publicKey);
      if (!isValid) {
        throw new Error('Delta patch signature verification failed');
      }
      console.log('✓ Signature verified');
    }

    // Extract delta bundle
    const tempDir = options.tempDir || join(process.cwd(), '.temp-apply');
    await mkdir(tempDir, { recursive: true });

    const deltaExtractPath = join(tempDir, 'delta');

    try {
      await this.extractBundle(deltaPath, deltaExtractPath);

      // Read delta manifest
      const manifest = await this.readDeltaManifest(deltaExtractPath);

      // Verify target version matches old version
      if (options.currentVersion) {
        if (manifest.oldVersion !== options.currentVersion) {
          throw new Error(`Version mismatch: expected ${manifest.oldVersion}, got ${options.currentVersion}`);
        }
      }

      // Apply delta operations
      await this.applyDeltaOperations(deltaExtractPath, targetPath, manifest);

      // Verify new version
      const newVersion = await this.getBundleVersion(targetPath);
      if (newVersion !== manifest.newVersion) {
        throw new Error(`Version mismatch after apply: expected ${manifest.newVersion}, got ${newVersion}`);
      }

      console.log(`✓ Delta patch applied successfully`);
      console.log(`  Updated from ${manifest.oldVersion} to ${manifest.newVersion}`);

      return {
        oldVersion: manifest.oldVersion,
        newVersion: manifest.newVersion,
        filesChanged: manifest.files.length
      };
    } finally {
      if (!options.keepTemp) {
        await this.cleanup(tempDir);
      }
    }
  }

  /**
   * Compute delta between two directories
   */
  async computeDelta(oldPath, newPath) {
    const files = [];
    const operations = [];
    let totalSize = 0;

    // Get file lists
    const oldFiles = await this.getFileList(oldPath);
    const newFiles = await this.getFileList(newPath);

    // Create maps for quick lookup
    const oldFileMap = new Map(oldFiles.map(f => [f.path, f]));
    const newFileMap = new Map(newFiles.map(f => [f.path, f]));

    // Find added and modified files
    for (const newFile of newFiles) {
      const oldFile = oldFileMap.get(newFile.path);

      if (!oldFile) {
        // New file
        operations.push({
          type: 'add',
          path: newFile.path,
          size: newFile.size,
          hash: newFile.hash
        });
        files.push({
          path: newFile.path,
          operation: 'add',
          size: newFile.size
        });
        totalSize += newFile.size;
      } else if (oldFile.hash !== newFile.hash) {
        // Modified file - create binary diff
        const diff = await this.createBinaryDiff(
          join(oldPath, oldFile.path),
          join(newPath, newFile.path)
        );
        
        operations.push({
          type: 'modify',
          path: newFile.path,
          size: diff.size,
          hash: newFile.hash,
          diffHash: diff.hash
        });
        files.push({
          path: newFile.path,
          operation: 'modify',
          size: diff.size,
          originalSize: oldFile.size,
          newSize: newFile.size
        });
        totalSize += diff.size;

        // Save diff to temp location
        await writeFile(join(newPath, `.delta-${newFile.path.replace(/\//g, '_')}`), diff.data);
      }
    }

    // Find deleted files
    for (const oldFile of oldFiles) {
      if (!newFileMap.has(oldFile.path)) {
        operations.push({
          type: 'delete',
          path: oldFile.path
        });
        files.push({
          path: oldFile.path,
          operation: 'delete'
        });
      }
    }

    return { files, operations, totalSize };
  }

  /**
   * Create binary diff between two files
   */
  async createBinaryDiff(oldFilePath, newFilePath) {
    const oldData = await readFile(oldFilePath);
    const newData = await readFile(newFilePath);

    // Simple binary diff using chunking
    // In production, would use more sophisticated diff algorithm (bsdiff, xdelta, etc.)
    const chunks = [];
    const chunkSize = this.config.chunkSize;

    let i = 0;
    while (i < newData.length) {
      const chunk = newData.slice(i, Math.min(i + chunkSize, newData.length));
      
      // Check if chunk exists in old file
      const oldIndex = oldData.indexOf(chunk);
      if (oldIndex !== -1) {
        // Reference to old file
        chunks.push({
          type: 'reference',
          offset: oldIndex,
          length: chunk.length
        });
      } else {
        // New data
        chunks.push({
          type: 'data',
          data: chunk
        });
      }
      i += chunkSize;
    }

    // Serialize diff
    const diffData = Buffer.from(JSON.stringify(chunks));
    const hash = createHash('sha256').update(newData).digest('hex');

    return {
      data: diffData,
      size: diffData.length,
      hash
    };
  }

  /**
   * Apply binary diff to reconstruct file
   */
  async applyBinaryDiff(oldFilePath, diffData, outputPath) {
    const oldData = await readFile(oldFilePath);
    const chunks = JSON.parse(diffData.toString());

    const parts = [];
    for (const chunk of chunks) {
      if (chunk.type === 'reference') {
        parts.push(oldData.slice(chunk.offset, chunk.offset + chunk.length));
      } else {
        parts.push(Buffer.from(chunk.data));
      }
    }

    const newData = Buffer.concat(parts);
    await writeFile(outputPath, newData);

    return newData;
  }

  /**
   * Apply delta operations to target
   */
  async applyDeltaOperations(deltaPath, targetPath, manifest) {
    // Ensure target directory exists
    await mkdir(targetPath, { recursive: true });

    for (const operation of manifest.operations) {
      switch (operation.type) {
        case 'add':
          // Copy new file from delta
          const addSource = join(deltaPath, 'files', operation.path);
          const addTarget = join(targetPath, operation.path);
          await mkdir(dirname(addTarget), { recursive: true });
          await this.copyFile(addSource, addTarget);
          break;

        case 'modify':
          // Apply binary diff
          const modifyOld = join(targetPath, operation.path);
          const modifyDiff = join(deltaPath, 'files', `.delta-${operation.path.replace(/\//g, '_')}`);
          const modifyTarget = join(targetPath, operation.path);
          
          if (existsSync(modifyOld)) {
            const diffData = await readFile(modifyDiff);
            await this.applyBinaryDiff(modifyOld, diffData, modifyTarget);
          } else {
            // File doesn't exist, copy from delta
            await this.copyFile(modifyDiff, modifyTarget);
          }
          break;

        case 'delete':
          // Delete file
          const deleteTarget = join(targetPath, operation.path);
          if (existsSync(deleteTarget)) {
            await this.deleteFile(deleteTarget);
          }
          break;
      }
    }
  }

  /**
   * Create delta bundle
   */
  async createDeltaBundle(delta, manifest, outputPath, options = {}) {
    await mkdir(dirname(outputPath), { recursive: true });

    const { create } = await import('archiver');
    const archive = create('zip', {
      zlib: { level: this.config.compressionLevel }
    });

    const output = createWriteStream(outputPath);
    archive.pipe(output);

    // Add manifest
    archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });

    // Add files
    for (const file of delta.files) {
      if (file.operation === 'add' || file.operation === 'modify') {
        if (file.operation === 'modify') {
          // Add diff file
          const diffPath = join(delta.newPath, `.delta-${file.path.replace(/\//g, '_')}`);
          if (existsSync(diffPath)) {
            archive.file(diffPath, { name: `files/${file.path}.diff` });
          }
        } else {
          // Add new file
          const sourcePath = join(delta.newPath, file.path);
          if (existsSync(sourcePath)) {
            archive.file(sourcePath, { name: `files/${file.path}` });
          }
        }
      }
    }

    await archive.finalize();

    // Update manifest with compressed size
    const stats = await stat(outputPath);
    manifest.compressedSize = stats.size;
  }

  /**
   * Extract bundle
   */
  async extractBundle(bundlePath, extractPath) {
    await mkdir(extractPath, { recursive: true });

    const zip = new extract(bundlePath);
    zip.extractAllTo(extractPath, true);
  }

  /**
   * Get file list with hashes from bundle
   */
  async getFileListFromBundle(bundlePath) {
    const files = [];
    const { readdir, stat } = await import('fs/promises');
    const { join } = await import('path');

    async function walkDir(dir, base = '') {
      const entries = await readdir(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = join(dir, entry.name);
        const relPath = base ? `${base}/${entry.name}` : entry.name;
        
        // Skip hidden files and delta temp files
        if (entry.name.startsWith('.') || entry.name.endsWith('.diff')) {
          continue;
        }
        
        if (entry.isDirectory()) {
          await walkDir(fullPath, relPath);
        } else if (entry.isFile()) {
          const stats = await stat(fullPath);
          const data = await readFile(fullPath);
          const hash = createHash('sha256').update(data).digest('hex');
          
          files.push({
            path: relPath,
            size: stats.size,
            hash
          });
        }
      }
    }

    await walkDir(bundlePath);
    return files;
  }

  /**
   * Get bundle version
   */
  async getBundleVersion(bundlePath) {
    // Extract and read version from bundle
    const tempPath = join(process.cwd(), '.temp-version');
    try {
      await this.extractBundle(bundlePath, tempPath);
      const manifestPath = join(tempPath, 'manifest.json');
      if (existsSync(manifestPath)) {
        const manifest = JSON.parse(await readFile(manifestPath, 'utf-8'));
        return manifest.version || 'unknown';
      }
    } catch (err) {
      // Fallback to filename or default
    }
    return 'unknown';
  }

  /**
   * Read delta manifest
   */
  async readDeltaManifest(deltaPath) {
    const manifestPath = join(deltaPath, 'manifest.json');
    if (!existsSync(manifestPath)) {
      throw new Error('Delta manifest not found');
    }
    return JSON.parse(await readFile(manifestPath, 'utf-8'));
  }

  /**
   * Update delta manifest
   */
  async updateDeltaManifest(deltaPath, manifest) {
    // Extract delta, update manifest, and recreate
    const tempDir = join(process.cwd(), '.temp-manifest');
    await mkdir(tempDir, { recursive: true });
    
    try {
      await this.extractBundle(deltaPath, tempDir);
      await writeFile(join(tempDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
      
      // Recreate delta bundle
      const { create } = await import('archiver');
      const archive = create('zip', {
        zlib: { level: this.config.compressionLevel }
      });
      const output = createWriteStream(deltaPath);
      archive.pipe(output);
      
      // Add all files from temp directory
      const { readdir, stat } = await import('fs/promises');
      async function addFiles(dir, base = '') {
        const entries = await readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = join(dir, entry.name);
          const relPath = base ? `${base}/${entry.name}` : entry.name;
          
          if (entry.isDirectory()) {
            await addFiles(fullPath, relPath);
          } else {
            archive.file(fullPath, { name: relPath });
          }
        }
      }
      
      await addFiles(tempDir);
      await archive.finalize();
    } finally {
      await this.cleanup(tempDir);
    }
  }

  /**
   * Sign delta
   */
  async signDelta(deltaPath, privateKey) {
    const data = await readFile(deltaPath);
    const sign = createSign(this.config.signatureAlgorithm);
    sign.update(data);
    sign.end();
    return sign.sign(privateKey, 'hex');
  }

  /**
   * Verify delta signature
   */
  async verifyDelta(deltaPath, publicKey) {
    // Extract delta to read manifest
    const tempDir = join(process.cwd(), '.temp-verify');
    await mkdir(tempDir, { recursive: true });
    
    try {
      await this.extractBundle(deltaPath, tempDir);
      const manifestPath = join(tempDir, 'manifest.json');
      
      if (!existsSync(manifestPath)) {
        return false;
      }

      const manifest = JSON.parse(await readFile(manifestPath, 'utf-8'));
      if (!manifest.signature) {
        return false;
      }

      // Verify signature on delta file
      const data = await readFile(deltaPath);
      const verify = createVerify(this.config.signatureAlgorithm);
      verify.update(data);
      verify.end();

      return verify.verify(publicKey, manifest.signature, 'hex');
    } catch (err) {
      return false;
    } finally {
      await this.cleanup(tempDir);
    }
  }

  /**
   * Copy file
   */
  async copyFile(source, target) {
    await mkdir(dirname(target), { recursive: true });
    const data = await readFile(source);
    await writeFile(target, data);
  }

  /**
   * Delete file
   */
  async deleteFile(filePath) {
    if (existsSync(filePath)) {
      const { rm } = await import('fs/promises');
      await rm(filePath);
    }
  }

  /**
   * Cleanup temporary directory
   */
  async cleanup(dirPath) {
    if (existsSync(dirPath)) {
      const { rm } = await import('fs/promises');
      await rm(dirPath, { recursive: true, force: true });
    }
  }
}

// Singleton instance
let deltaEngineInstance = null;

export function getDeltaEngine() {
  if (!deltaEngineInstance) {
    deltaEngineInstance = new DeltaEngine();
  }
  return deltaEngineInstance;
}

