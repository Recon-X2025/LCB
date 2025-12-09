/**
 * Support Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { generateSupportBundle } from './support-bundle.js';
import { logger } from '../utils/logger.js';

export function registerSupportCommands(program) {
  program
    .command('support bundle <out>')
    .description('Generate support bundle for troubleshooting')
    .option('-v, --verbose', 'Verbose output')
    .action(async (out, options) => {
      try {
        logger.info(`Generating support bundle: ${out}...`);

        // Call the support bundle generator
        const bundlePath = out.endsWith('.zip') ? out : `${out}.zip`;
        await generateSupportBundle(bundlePath, options);

        logger.success(`✓ Support bundle created: ${bundlePath}`);
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error generating support bundle: ${err.message}`);
        process.exit(1);
      }
    });
}
