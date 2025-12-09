/**
 * License Management Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';
import { getLicenseManager } from '../../licensing/LicenseManager.js';
import { writeFile } from 'fs/promises';

export function registerLicenseCommands(program) {
  const licenseCmd = program
    .command('license')
    .description('Manage licenses');

  // Generate license
  licenseCmd
    .command('generate')
    .description('Generate a license key')
    .requiredOption('-t, --type <type>', 'License type: offline or online', (value) => {
      if (!['offline', 'online'].includes(value)) {
        throw new Error('Type must be "offline" or "online"');
      }
      return value;
    })
    .option('-e, --expiry <date>', 'Expiry date (YYYY-MM-DD)')
    .option('-c, --customer <name>', 'Customer name')
    .option('-f, --features <features>', 'Comma-separated features', '*')
    .option('-o, --out <file>', 'Output file path', 'license.json')
    .action(async (options) => {
      try {
        logger.info('Generating license...');

        const licenseManager = getLicenseManager();
        await licenseManager.initialize();

        const licenseData = {
          customer: options.customer || 'Default Customer',
          features: options.features.split(',').map(f => f.trim()),
          expiresAt: options.expiry ? new Date(options.expiry).toISOString() : null
        };

        const license = await licenseManager.generateLicense(licenseData);

        // Save to file
        await writeFile(options.out, license, 'utf-8');

        logger.success(`✓ License generated: ${options.out}`);
        logger.info(`  Type: ${options.type}`);
        if (options.expiry) {
          logger.info(`  Expires: ${options.expiry}`);
        }
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error generating license: ${err.message}`);
        process.exit(1);
      }
    });

  // Activate license
  licenseCmd
    .command('activate')
    .description('Activate a license')
    .requiredOption('-f, --file <file>', 'License file path')
    .action(async (options) => {
      try {
        logger.info(`Activating license from: ${options.file}...`);

        const response = await apiRequest('POST', '/api/license/activate/offline', {
          licenseFilePath: options.file
        });

        if (response.success) {
          logger.success('✓ License activated');
          logger.info(`  Customer: ${response.license?.customer || 'N/A'}`);
          logger.info(`  Features: ${response.license?.features?.join(', ') || 'N/A'}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to activate license: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error activating license: ${err.message}`);
        process.exit(1);
      }
    });
}

