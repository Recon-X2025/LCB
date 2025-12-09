/**
 * Tests for Region Export/Import functionality
 */

import { describe, it, before, after } from 'mocha';
import { expect } from 'chai';
import { getRegionExporter } from '../src/region/RegionExporter.js';
import { getRegionImporter } from '../src/region/RegionImporter.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import { readFile, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';

describe('Region Export/Import', () => {
  let exporter;
  let importer;
  let storageManager;
  const testTenant = 'test-tenant';
  const testExportFile = './data/test-export.lcregion';

  before(async () => {
    exporter = getRegionExporter();
    importer = getRegionImporter();
    storageManager = getStorageManager();
    await storageManager.initialize();
    await exporter.initialize();
    await importer.initialize();

    // Create test data
    await storageManager.put(`tenant:${testTenant}:test-key`, { value: 'test-value' });
    await storageManager.put(`tenant:${testTenant}:another-key`, { value: 'another-value' });
  });

  after(async () => {
    // Cleanup test export file
    if (existsSync(testExportFile)) {
      await unlink(testExportFile);
    }
  });

  describe('Export', () => {
    it('should export region data for a tenant', async () => {
      const exportResult = await exporter.exportRegion(testTenant);

      expect(exportResult).to.have.property('encryptedData');
      expect(exportResult).to.have.property('metadata');
      expect(exportResult.metadata).to.have.property('tenant', testTenant);
      expect(exportResult.metadata).to.have.property('integrityHash');
      expect(exportResult.metadata).to.have.property('signature');
    });

    it('should include storage data in export', async () => {
      const exportResult = await exporter.exportRegion(testTenant);
      
      // Decrypt the data to verify contents
      const { KeyStorage } = await import('../src/crypto/KeyStorage.js');
      const { AESEncryption } = await import('../src/crypto/AESEncryption.js');
      const ks = new KeyStorage();
      await ks.initialize();
      const encryptionKey = await ks.getEncryptionKey('region-export');
      const encryption = new AESEncryption(encryptionKey);
      const decrypted = encryption.decrypt(exportResult.encryptedData);

      expect(decrypted.data).to.have.property('storage');
      expect(decrypted.data.storage).to.have.property(`tenant:${testTenant}:test-key`);
    });

    it('should encrypt data with AES-256-GCM', async () => {
      const exportResult = await exporter.exportRegion(testTenant);

      // Encrypted data should be a string (not JSON)
      expect(exportResult.encryptedData).to.be.a('string');
      // Should contain colons (format: iv:authTag:encrypted)
      expect(exportResult.encryptedData).to.include(':');
    });

    it('should calculate integrity hash', async () => {
      const exportResult = await exporter.exportRegion(testTenant);

      expect(exportResult.metadata.integrityHash).to.be.a('string');
      expect(exportResult.metadata.integrityHash).to.have.length(64); // SHA-256 hex
    });

    it('should generate signature', async () => {
      const exportResult = await exporter.exportRegion(testTenant);

      expect(exportResult.metadata.signature).to.be.a('string');
      expect(exportResult.metadata.signature).to.have.length(64); // SHA-256 HMAC hex
    });

    it('should save export to file', async () => {
      const exportResult = await exporter.exportRegion(testTenant);
      await exporter.saveToFile(exportResult, testExportFile);

      expect(existsSync(testExportFile)).to.be.true;

      const fileContent = JSON.parse(await readFile(testExportFile, 'utf-8'));
      expect(fileContent).to.have.property('format', 'lcregion');
      expect(fileContent).to.have.property('version', '1.0.0');
      expect(fileContent).to.have.property('metadata');
      expect(fileContent).to.have.property('data');
    });
  });

  describe('Import', () => {
    it('should validate import file format', async () => {
      const exportResult = await exporter.exportRegion(testTenant);
      await exporter.saveToFile(exportResult, testExportFile);

      const validation = await importer.validateImportFile(testExportFile);

      expect(validation).to.have.property('valid', true);
      expect(validation).to.have.property('tenant', testTenant);
      expect(validation).to.have.property('itemsCount');
      expect(validation).to.have.property('size');
    });

    it('should verify integrity hash', async () => {
      const exportResult = await exporter.exportRegion(testTenant);
      await exporter.saveToFile(exportResult, testExportFile);

      const validation = await importer.validateImportFile(testExportFile);
      expect(validation.valid).to.be.true;
    });

    it('should verify signature', async () => {
      const exportResult = await exporter.exportRegion(testTenant);
      await exporter.saveToFile(exportResult, testExportFile);

      const validation = await importer.validateImportFile(testExportFile);
      expect(validation.valid).to.be.true;
    });

    it('should fail validation on corrupted file', async () => {
      // Create a corrupted file
      await storageManager.put('corrupted-file', JSON.stringify({
        format: 'lcregion',
        version: '1.0.0',
        metadata: {},
        data: 'corrupted-data'
      }));

      try {
        const tempFile = './data/corrupted.lcregion';
        await storageManager.put('file-content', 'corrupted');
        // This should fail
        await importer.validateImportFile(tempFile);
        expect.fail('Should have thrown an error');
      } catch (err) {
        expect(err.message).to.include('Invalid');
      }
    });

    it('should import region data', async () => {
      // Create a new tenant for import test
      const importTenant = 'import-test-tenant';
      const exportResult = await exporter.exportRegion(testTenant);
      await exporter.saveToFile(exportResult, testExportFile);

      const importResult = await importer.importRegion(testExportFile, {
        overwrite: false,
        dryRun: false
      });

      expect(importResult).to.have.property('success', true);
      expect(importResult).to.have.property('tenant', testTenant);
      expect(importResult).to.have.property('itemsImported');
    });

    it('should support dry run mode', async () => {
      const exportResult = await exporter.exportRegion(testTenant);
      await exporter.saveToFile(exportResult, testExportFile);

      const importResult = await importer.importRegion(testExportFile, {
        overwrite: false,
        dryRun: true
      });

      expect(importResult).to.have.property('success', true);
      expect(importResult).to.have.property('dryRun', true);
      expect(importResult).to.have.property('itemsCount');
    });
  });

  describe('Round-trip', () => {
    it('should export and import data correctly', async () => {
      // Export
      const exportResult = await exporter.exportRegion(testTenant);
      await exporter.saveToFile(exportResult, testExportFile);

      // Clear the test data
      await storageManager.delete(`tenant:${testTenant}:test-key`);

      // Import
      const importResult = await importer.importRegion(testExportFile, {
        overwrite: true
      });

      expect(importResult.success).to.be.true;

      // Verify data was restored
      const restoredData = await storageManager.get(`tenant:${testTenant}:test-key`);
      expect(restoredData).to.not.be.null;
      expect(restoredData.value).to.equal('test-value');
    });

    it('should maintain data integrity through export/import', async () => {
      // Export
      const exportResult = await exporter.exportRegion(testTenant);
      const originalHash = exportResult.metadata.integrityHash;

      // Save and validate
      await exporter.saveToFile(exportResult, testExportFile);
      const validation = await importer.validateImportFile(testExportFile);

      expect(validation.valid).to.be.true;
      // The integrity hash should match
      const fileContent = JSON.parse(await readFile(testExportFile, 'utf-8'));
      expect(fileContent.metadata.integrityHash).to.equal(originalHash);
    });
  });
});

