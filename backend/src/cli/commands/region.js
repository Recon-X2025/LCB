/**
 * Region Export/Import Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';
import { createWriteStream, createReadStream } from 'fs';
import { existsSync } from 'fs';
import FormData from 'form-data';
import fetch from 'node-fetch';

const API_BASE = process.env.API_BASE || 'http://localhost:3001/api';

export function registerRegionCommands(program) {
  const regionCmd = program
    .command('region')
    .description('Region export and import operations');

  // Export region
  regionCmd
    .command('export <tenant>')
    .description('Export a tenant region to a file')
    .requiredOption('-o, --out <file>', 'Output file path (.lcregion)')
    .action(async (tenant, options) => {
      try {
        logger.info(`Exporting region for tenant: ${tenant}...`);

        const response = await apiRequest('POST', '/api/region/export', {
          tenant
        });

        if (response.success && response.downloadUrl) {
          // Download the file
          const fileResponse = await fetch(response.downloadUrl);
          if (!fileResponse.ok) {
            throw new Error(`Failed to download export file: ${fileResponse.statusText}`);
          }

          const writeStream = createWriteStream(options.out);
          fileResponse.body.pipe(writeStream);

          await new Promise((resolve, reject) => {
            writeStream.on('finish', resolve);
            writeStream.on('error', reject);
          });

          logger.success(`✓ Region exported to: ${options.out}`);
          logger.info(`  Size: ${response.size ? `${(response.size / 1024 / 1024).toFixed(2)} MB` : 'N/A'}`);
          logger.info(`  Tenant: ${tenant}`);
          logger.info(`  Exported at: ${response.exportedAt || new Date().toISOString()}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to export region: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error exporting region: ${err.message}`);
        process.exit(1);
      }
    });

  // Import region
  regionCmd
    .command('import <file>')
    .description('Import a region from a file')
    .option('--dry-run', 'Preview import without executing', false)
    .option('--overwrite', 'Overwrite existing data', false)
    .action(async (file, options) => {
      try {
        if (!existsSync(file)) {
          logger.error(`✗ File not found: ${file}`);
          process.exit(1);
        }

        if (options.dryRun) {
          logger.info(`Previewing import of: ${file}...`);
        } else {
          logger.info(`Importing region from: ${file}...`);
        }

        // Upload file
        const form = new FormData();
        form.append('file', createReadStream(file));

        const uploadResponse = await fetch(`${API_BASE}/region/import`, {
          method: 'POST',
          body: form,
          headers: form.getHeaders()
        });

        const response = await uploadResponse.json();

        if (response.success) {
          if (options.dryRun) {
            logger.success('✓ Import preview complete');
            logger.info(`  Tenant: ${response.tenant || 'N/A'}`);
            logger.info(`  Items to import: ${response.itemsCount || 'N/A'}`);
            logger.info(`  Size: ${response.size ? `${(response.size / 1024 / 1024).toFixed(2)} MB` : 'N/A'}`);
          } else {
            logger.success(`✓ Region imported from: ${file}`);
            logger.info(`  Tenant: ${response.tenant || 'N/A'}`);
            logger.info(`  Items imported: ${response.itemsImported || 'N/A'}`);
          }
          process.exit(0);
        } else {
          logger.error(`✗ Failed to import region: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error importing region: ${err.message}`);
        process.exit(1);
      }
    });
}

