/**
 * Tests for Delta Update Engine
 */

import { describe, it, before, after, beforeEach } from 'mocha';
import { expect } from 'chai';
import { DeltaEngine, getDeltaEngine } from '../src/update/delta.js';
import { writeFile, readFile, mkdir, rm } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { createHash, generateKeyPairSync } from 'crypto';

describe('Delta Update Engine', () => {
  let deltaEngine;
  let testDir;
  let oldBundlePath;
  let newBundlePath;
  let keyPair;

  before(async () => {
    deltaEngine = getDeltaEngine();
    testDir = join(process.cwd(), '.test-delta');
    await mkdir(testDir, { recursive: true });

    // Generate test key pair
    keyPair = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });
  });

  after(async () => {
    // Cleanup
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true, force: true });
    }
  });

  beforeEach(async () => {
    // Create test bundles
    oldBundlePath = join(testDir, 'old.lcbundle');
    newBundlePath = join(testDir, 'new.lcbundle');

    // Create simple test bundles (zip files)
    await createTestBundle(oldBundlePath, {
      version: '1.0.0',
      files: {
        'app.js': 'console.log("Version 1.0.0");',
        'config.json': '{"version": "1.0.0"}',
        'data.txt': 'Old data content'
      }
    });

    await createTestBundle(newBundlePath, {
      version: '1.1.0',
      files: {
        'app.js': 'console.log("Version 1.1.0");',
        'config.json': '{"version": "1.1.0"}',
        'data.txt': 'New data content',
        'newfile.js': 'console.log("New file");'
      }
    });
  });

  describe('Delta Creation', () => {
    it('should create delta patch between two bundles', async () => {
      const deltaPath = join(testDir, 'test.lcdelta');

      const result = await deltaEngine.createDelta(
        oldBundlePath,
        newBundlePath,
        deltaPath
      );

      expect(result).to.have.property('deltaPath', deltaPath);
      expect(result).to.have.property('manifest');
      expect(result.manifest.oldVersion).to.equal('1.0.0');
      expect(result.manifest.newVersion).to.equal('1.1.0');
      expect(result.manifest.files).to.be.an('array');
      expect(existsSync(deltaPath)).to.be.true;
    });

    it('should include file operations in delta', async () => {
      const deltaPath = join(testDir, 'test.lcdelta');

      const result = await deltaEngine.createDelta(
        oldBundlePath,
        newBundlePath,
        deltaPath
      );

      const operations = result.manifest.operations;
      expect(operations.length).to.be.greaterThan(0);

      // Should have modify operations for changed files
      const modifyOps = operations.filter(op => op.type === 'modify');
      expect(modifyOps.length).to.be.greaterThan(0);

      // Should have add operations for new files
      const addOps = operations.filter(op => op.type === 'add');
      expect(addOps.length).to.be.greaterThan(0);
    });

    it('should sign delta when private key provided', async () => {
      const deltaPath = join(testDir, 'signed.lcdelta');

      const result = await deltaEngine.createDelta(
        oldBundlePath,
        newBundlePath,
        deltaPath,
        { privateKey: keyPair.privateKey }
      );

      expect(result.manifest).to.have.property('signature');
      expect(result.manifest.signature).to.be.a('string');
      expect(result.manifest.signature.length).to.be.greaterThan(0);
    });

    it('should fail when old bundle not found', async () => {
      const deltaPath = join(testDir, 'test.lcdelta');

      try {
        await deltaEngine.createDelta(
          'nonexistent.lcbundle',
          newBundlePath,
          deltaPath
        );
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('not found');
      }
    });

    it('should fail when new bundle not found', async () => {
      const deltaPath = join(testDir, 'test.lcdelta');

      try {
        await deltaEngine.createDelta(
          oldBundlePath,
          'nonexistent.lcbundle',
          deltaPath
        );
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('not found');
      }
    });
  });

  describe('Delta Application', () => {
    it('should apply delta patch successfully', async () => {
      const deltaPath = join(testDir, 'test.lcdelta');
      const targetPath = join(testDir, 'target');

      // Create delta
      await deltaEngine.createDelta(
        oldBundlePath,
        newBundlePath,
        deltaPath
      );

      // Create initial target (old version)
      await mkdir(targetPath, { recursive: true });
      await createTestBundle(join(targetPath, 'bundle.lcbundle'), {
        version: '1.0.0',
        files: {
          'app.js': 'console.log("Version 1.0.0");',
          'config.json': '{"version": "1.0.0"}',
          'data.txt': 'Old data content'
        }
      });

      // Apply delta
      const result = await deltaEngine.applyDelta(
        deltaPath,
        targetPath,
        { currentVersion: '1.0.0' }
      );

      expect(result.oldVersion).to.equal('1.0.0');
      expect(result.newVersion).to.equal('1.1.0');
      expect(result.filesChanged).to.be.greaterThan(0);
    });

    it('should verify signature when applying delta', async () => {
      const deltaPath = join(testDir, 'signed.lcdelta');
      const targetPath = join(testDir, 'target');

      // Create signed delta
      await deltaEngine.createDelta(
        oldBundlePath,
        newBundlePath,
        deltaPath,
        { privateKey: keyPair.privateKey }
      );

      // Create initial target
      await mkdir(targetPath, { recursive: true });
      await createTestBundle(join(targetPath, 'bundle.lcbundle'), {
        version: '1.0.0',
        files: {
          'app.js': 'console.log("Version 1.0.0");'
        }
      });

      // Apply with signature verification
      const result = await deltaEngine.applyDelta(
        deltaPath,
        targetPath,
        {
          publicKey: keyPair.publicKey,
          currentVersion: '1.0.0'
        }
      );

      expect(result.newVersion).to.equal('1.1.0');
    });

    it('should fail when signature verification fails', async () => {
      const deltaPath = join(testDir, 'signed.lcdelta');
      const targetPath = join(testDir, 'target');

      // Create signed delta
      await deltaEngine.createDelta(
        oldBundlePath,
        newBundlePath,
        deltaPath,
        { privateKey: keyPair.privateKey }
      );

      // Create initial target
      await mkdir(targetPath, { recursive: true });
      await createTestBundle(join(targetPath, 'bundle.lcbundle'), {
        version: '1.0.0',
        files: {}
      });

      // Generate different key pair
      const wrongKeyPair = generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: {
          type: 'spki',
          format: 'pem'
        },
        privateKeyEncoding: {
          type: 'pkcs8',
          format: 'pem'
        }
      });

      try {
        await deltaEngine.applyDelta(
          deltaPath,
          targetPath,
          {
            publicKey: wrongKeyPair.publicKey,
            currentVersion: '1.0.0'
          }
        );
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('signature verification failed');
      }
    });

    it('should fail when version mismatch', async () => {
      const deltaPath = join(testDir, 'test.lcdelta');
      const targetPath = join(testDir, 'target');

      // Create delta
      await deltaEngine.createDelta(
        oldBundlePath,
        newBundlePath,
        deltaPath
      );

      // Create initial target with wrong version
      await mkdir(targetPath, { recursive: true });
      await createTestBundle(join(targetPath, 'bundle.lcbundle'), {
        version: '0.9.0',
        files: {}
      });

      try {
        await deltaEngine.applyDelta(
          deltaPath,
          targetPath,
          { currentVersion: '0.9.0' }
        );
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('Version mismatch');
      }
    });
  });

  describe('Delta Verification', () => {
    it('should verify valid delta signature', async () => {
      const deltaPath = join(testDir, 'signed.lcdelta');

      // Create signed delta
      await deltaEngine.createDelta(
        oldBundlePath,
        newBundlePath,
        deltaPath,
        { privateKey: keyPair.privateKey }
      );

      const isValid = await deltaEngine.verifyDelta(deltaPath, keyPair.publicKey);
      expect(isValid).to.be.true;
    });

    it('should reject invalid delta signature', async () => {
      const deltaPath = join(testDir, 'signed.lcdelta');

      // Create signed delta
      await deltaEngine.createDelta(
        oldBundlePath,
        newBundlePath,
        deltaPath,
        { privateKey: keyPair.privateKey }
      );

      // Generate different key pair
      const wrongKeyPair = generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: {
          type: 'spki',
          format: 'pem'
        }
      });

      const isValid = await deltaEngine.verifyDelta(deltaPath, wrongKeyPair.publicKey);
      expect(isValid).to.be.false;
    });

    it('should reject unsigned delta', async () => {
      const deltaPath = join(testDir, 'unsigned.lcdelta');

      // Create unsigned delta
      await deltaEngine.createDelta(
        oldBundlePath,
        newBundlePath,
        deltaPath
      );

      const isValid = await deltaEngine.verifyDelta(deltaPath, keyPair.publicKey);
      expect(isValid).to.be.false;
    });
  });

  describe('End-to-End: Offline Delta Application', () => {
    it('should simulate offline node applying delta', async function() {
      this.timeout(10000);

      // Create initial installation (v1.0.0)
      const installPath = join(testDir, 'installation');
      await mkdir(installPath, { recursive: true });
      await createTestBundle(join(installPath, 'bundle.lcbundle'), {
        version: '1.0.0',
        files: {
          'app.js': 'console.log("v1.0.0");',
          'config.json': '{"version": "1.0.0"}'
        }
      });

      // Create new version bundle (v1.1.0)
      const newVersionPath = join(testDir, 'v1.1.0.lcbundle');
      await createTestBundle(newVersionPath, {
        version: '1.1.0',
        files: {
          'app.js': 'console.log("v1.1.0");',
          'config.json': '{"version": "1.1.0"}',
          'newfeature.js': 'console.log("New feature");'
        }
      });

      // Create delta patch (offline - no network)
      const deltaPath = join(testDir, 'update.lcdelta');
      await deltaEngine.createDelta(
        join(installPath, 'bundle.lcbundle'),
        newVersionPath,
        deltaPath,
        { privateKey: keyPair.privateKey }
      );

      // Simulate offline node receiving delta
      // Node verifies signature
      const isValid = await deltaEngine.verifyDelta(deltaPath, keyPair.publicKey);
      expect(isValid).to.be.true;

      // Node applies delta
      const result = await deltaEngine.applyDelta(
        deltaPath,
        installPath,
        {
          publicKey: keyPair.publicKey,
          currentVersion: '1.0.0'
        }
      );

      // Verify update successful
      expect(result.oldVersion).to.equal('1.0.0');
      expect(result.newVersion).to.equal('1.1.0');

      // Verify installation is now at new version
      const updatedBundle = join(installPath, 'bundle.lcbundle');
      const version = await deltaEngine.getBundleVersion(updatedBundle);
      expect(version).to.equal('1.1.0');
    });
  });
});

/**
 * Helper function to create test bundle
 */
async function createTestBundle(bundlePath, content) {
  const { create } = await import('archiver');
  const { createWriteStream, mkdir } = await import('fs/promises');
  const { dirname } = await import('path');

  await mkdir(dirname(bundlePath), { recursive: true });

  const archive = create('zip');
  const output = createWriteStream(bundlePath);
  archive.pipe(output);

  // Add manifest
  archive.append(JSON.stringify({ version: content.version }), { name: 'manifest.json' });

  // Add files
  for (const [filePath, fileContent] of Object.entries(content.files)) {
    archive.append(fileContent, { name: filePath });
  }

  await archive.finalize();

  return new Promise((resolve, reject) => {
    output.on('close', resolve);
    output.on('error', reject);
  });
}

