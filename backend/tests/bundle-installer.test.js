/**
 * Tests for Bundle Installer - Offline plugin bundle installation
 */

import { describe, it, before, after, beforeEach } from 'mocha';
import { expect } from 'chai';
import { BundleInstaller, getBundleInstaller } from '../src/plugins/BundleInstaller.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { getKMSEdge } from '../src/crypto/kms-edge.js';
import { writeFile, mkdir, readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import AdmZip from 'adm-zip';
import crypto from 'crypto';

describe('Bundle Installer', () => {
  let installer;
  let storageManager;
  let kmsEdge;
  let testDir;
  let bundlePath;

  before(async () => {
    storageManager = getStorageManager();
    await storageManager.initialize();

    kmsEdge = getKMSEdge({
      hardwareBacked: false,
      fipsMode: false
    });
    await kmsEdge.initialize();

    testDir = join(process.cwd(), 'test-bundles');
    await mkdir(testDir, { recursive: true });
  });

  beforeEach(() => {
    installer = new BundleInstaller({
      pluginsPath: join(testDir, 'plugins'),
      verifySignatures: true,
      allowUnsigned: false
    });
  });

  after(async () => {
    // Cleanup test files
  });

  describe('Initialization', () => {
    it('should initialize bundle installer', async () => {
      await installer.initialize();

      expect(installer.initialized).to.be.true;
      expect(installer.storageManager).to.not.be.null;
      expect(installer.kmsEdge).to.not.be.null;
    });
  });

  describe('Bundle Creation', () => {
    it('should create signed bundle', async () => {
      await installer.initialize();

      // Create test plugin
      const pluginPath = join(testDir, 'test-plugin');
      await mkdir(pluginPath, { recursive: true });

      const manifest = {
        id: 'com.test.plugin',
        name: 'Test Plugin',
        version: '1.0.0',
        description: 'Test plugin',
        edgeCompatibility: {
          minMemory: 1024 * 1024 * 1024, // 1GB
          minCpu: 1
        },
        permissions: {
          kv: ['test-namespace'],
          storage: ['test-bucket']
        }
      };

      await writeFile(
        join(pluginPath, 'manifest.json'),
        JSON.stringify(manifest, null, 2)
      );

      // Create test file
      await writeFile(
        join(pluginPath, 'index.js'),
        'export default {};'
      );

      // Generate key pair for signing
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
      });

      const outputPath = join(testDir, 'test-plugin.lcpkg');
      const result = await installer.createBundle(pluginPath, outputPath, {
        privateKey,
        algorithm: 'SHA256'
      });

      expect(result.success).to.be.true;
      expect(result.signed).to.be.true;
      expect(existsSync(outputPath)).to.be.true;
    });
  });

  describe('Bundle Installation', () => {
    it('should install signed bundle', async () => {
      await installer.initialize();

      // Create test bundle
      const bundle = await createTestBundle(testDir, 'test-plugin-1', {
        signed: true
      });

      const result = await installer.installFromBundle(bundle.path);

      expect(result.success).to.be.true;
      expect(result.pluginId).to.equal('com.test.plugin-1');
      expect(result.manifest).to.have.property('id', 'com.test.plugin-1');
    });

    it('should verify bundle signature', async () => {
      await installer.initialize();

      // Create signed bundle
      const bundle = await createTestBundle(testDir, 'test-plugin-2', {
        signed: true
      });

      const result = await installer.installFromBundle(bundle.path);

      expect(result.success).to.be.true;
    });

    it('should reject invalid signature', async () => {
      await installer.initialize();

      // Create bundle with invalid signature
      const bundle = await createTestBundle(testDir, 'test-plugin-3', {
        signed: true,
        invalidSignature: true
      });

      try {
        await installer.installFromBundle(bundle.path);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('signature');
      }
    });

    it('should reject unsigned bundle when signatures required', async () => {
      await installer.initialize();

      // Create unsigned bundle
      const bundle = await createTestBundle(testDir, 'test-plugin-4', {
        signed: false
      });

      try {
        await installer.installFromBundle(bundle.path);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('signature');
      }
    });

    it('should allow unsigned bundle when allowed', async () => {
      const permissiveInstaller = new BundleInstaller({
        pluginsPath: join(testDir, 'plugins'),
        verifySignatures: true,
        allowUnsigned: true
      });
      await permissiveInstaller.initialize();

      // Create unsigned bundle
      const bundle = await createTestBundle(testDir, 'test-plugin-5', {
        signed: false
      });

      const result = await permissiveInstaller.installFromBundle(bundle.path);

      expect(result.success).to.be.true;
    });
  });

  describe('Edge Compatibility', () => {
    it('should check edge compatibility', async () => {
      await installer.initialize();

      const manifest = {
        id: 'com.test.edge-plugin',
        name: 'Edge Plugin',
        version: '1.0.0',
        edgeCompatibility: {
          minMemory: 1024 * 1024 * 1024, // 1GB
          minCpu: 1
        }
      };

      const compatible = installer.checkEdgeCompatibility(manifest.edgeCompatibility);
      expect(compatible.compatible).to.be.true;
    });

    it('should reject incompatible plugin', async () => {
      await installer.initialize();

      // Create bundle with high memory requirement
      const bundle = await createTestBundle(testDir, 'test-plugin-6', {
        signed: true,
        manifest: {
          id: 'com.test.incompatible',
          name: 'Incompatible Plugin',
          version: '1.0.0',
          edgeCompatibility: {
            minMemory: 1000 * 1024 * 1024 * 1024, // 1TB (impossible)
            minCpu: 100
          }
        }
      });

      try {
        await installer.installFromBundle(bundle.path);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('compatible');
      }
    });
  });

  describe('Permission Validation', () => {
    it('should validate permissions', async () => {
      await installer.initialize();

      const manifest = {
        id: 'com.test.permission-plugin',
        name: 'Permission Plugin',
        version: '1.0.0',
        permissions: {
          kv: ['test-namespace'],
          storage: ['test-bucket']
        }
      };

      await installer.validatePermissions(manifest.permissions);
      // Should not throw
    });

    it('should reject invalid permissions', async () => {
      await installer.initialize();

      const manifest = {
        id: 'com.test.invalid-permission',
        name: 'Invalid Permission Plugin',
        version: '1.0.0',
        permissions: ['system:admin', 'dangerous:operation']
      };

      try {
        await installer.validatePermissions(manifest.permissions);
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('not allowed');
      }
    });
  });

  describe('End-to-End Offline Install', () => {
    it('should complete offline install workflow', async function() {
      this.timeout(10000);

      await installer.initialize();

      // Step 1: Create signed bundle
      const bundle = await createTestBundle(testDir, 'e2e-plugin', {
        signed: true,
        manifest: {
          id: 'com.test.e2e-plugin',
          name: 'E2E Test Plugin',
          version: '1.0.0',
          description: 'End-to-end test plugin',
          edgeCompatibility: {
            minMemory: 1024 * 1024 * 1024,
            minCpu: 1
          },
          permissions: {
            kv: ['e2e-namespace'],
            storage: ['e2e-bucket']
          }
        }
      });

      // Step 2: Install bundle
      const result = await installer.installFromBundle(bundle.path);

      expect(result.success).to.be.true;
      expect(result.pluginId).to.equal('com.test.e2e-plugin');
      expect(result.manifest).to.have.property('edgeCompatibility');

      // Step 3: Verify plugin installed
      const pluginPath = result.pluginPath;
      expect(existsSync(pluginPath)).to.be.true;
      expect(existsSync(join(pluginPath, 'manifest.json'))).to.be.true;

      // Step 4: Verify permissions respected
      const stored = await storageManager.get(`plugins:${result.pluginId}`);
      expect(stored).to.not.be.null;
      expect(stored.permissions).to.deep.equal(['kv:e2e-namespace', 'storage:e2e-bucket']);
    });
  });
});

/**
 * Helper function to create test bundle
 */
async function createTestBundle(testDir, name, options = {}) {
  const {
    signed = false,
    invalidSignature = false,
    manifest = {
      id: `com.test.${name}`,
      name: name,
      version: '1.0.0',
      description: 'Test plugin'
    }
  } = options;

  // Create plugin directory
  const pluginPath = join(testDir, name);
  await mkdir(pluginPath, { recursive: true });

  // Write manifest
  await writeFile(
    join(pluginPath, 'manifest.json'),
    JSON.stringify(manifest, null, 2)
  );

  // Write test file
  await writeFile(
    join(pluginPath, 'index.js'),
    'export default {};'
  );

  // Create bundle
  const zip = new AdmZip();
  zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2)));

  // Add plugin files
  const indexData = await readFile(join(pluginPath, 'index.js'));
  zip.addFile('index.js', indexData);

  // Add metadata
  const metadata = {
    createdAt: new Date().toISOString(),
    version: manifest.version
  };
  zip.addFile('metadata.json', Buffer.from(JSON.stringify(metadata, null, 2)));

  // Add signature if requested
  if (signed) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });

    const signatureData = JSON.stringify({ manifest, metadata });
    const sign = crypto.createSign('SHA256');
    sign.update(signatureData);
    sign.end();

    let signature = sign.sign(privateKey, 'hex');
    if (invalidSignature) {
      signature = signature.substring(0, signature.length - 1) + 'X'; // Corrupt signature
    }

    const signatureObj = {
      algorithm: 'SHA256',
      signature,
      publicKey
    };

    zip.addFile('signature.json', Buffer.from(JSON.stringify(signatureObj, null, 2)));
  }

  // Write bundle
  const bundlePath = join(testDir, `${name}.lcpkg`);
  zip.writeZip(bundlePath);

  return { path: bundlePath, manifest };
}

