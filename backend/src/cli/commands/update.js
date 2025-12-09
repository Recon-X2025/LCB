/**
 * Update Commands - Delta patching and updates
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { logger } from '../utils/logger.js';
import { getDeltaEngine } from '../../update/delta.js';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';

export function registerUpdateCommands(program) {
  const updateCmd = program
    .command('update')
    .description('Delta update operations');

  // Create delta
  updateCmd
    .command('create-delta <oldBundle> <newBundle>')
    .description('Create delta patch between two release bundles')
    .option('-o, --out <path>', 'Output delta file path', 'update.lcdelta')
    .option('--private-key <path>', 'Private key for signing delta')
    .option('--keep-temp', 'Keep temporary files after build')
    .action(async (oldBundle, newBundle, options) => {
      try {
        if (!existsSync(oldBundle)) {
          logger.error(`Old bundle not found: ${oldBundle}`);
          process.exit(1);
        }

        if (!existsSync(newBundle)) {
          logger.error(`New bundle not found: ${newBundle}`);
          process.exit(1);
        }

        logger.info(`Creating delta from ${oldBundle} to ${newBundle}...`);

        const deltaEngine = getDeltaEngine();
        
        let privateKey = null;
        if (options.privateKey) {
          if (!existsSync(options.privateKey)) {
            logger.error(`Private key not found: ${options.privateKey}`);
            process.exit(1);
          }
          privateKey = await readFile(options.privateKey, 'utf-8');
        }

        const result = await deltaEngine.createDelta(
          oldBundle,
          newBundle,
          options.out,
          {
            privateKey,
            keepTemp: options.keepTemp
          }
        );

        logger.success(`✓ Delta patch created: ${options.out}`);
        console.log(`  Size: ${(result.size / 1024 / 1024).toFixed(2)}MB`);
        console.log(`  Files changed: ${result.manifest.files.length}`);
        console.log(`  Old version: ${result.manifest.oldVersion}`);
        console.log(`  New version: ${result.manifest.newVersion}`);

        if (result.manifest.signature) {
          console.log(`  Signature: ${result.manifest.signature.substring(0, 16)}...`);
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error creating delta: ${err.message}`);
        process.exit(1);
      }
    });

  // Apply delta
  updateCmd
    .command('apply-delta <deltaPath>')
    .description('Apply delta patch to current installation')
    .option('-t, --target <path>', 'Target installation path', './')
    .option('--public-key <path>', 'Public key for verifying delta signature')
    .option('--current-version <version>', 'Current version (for verification)')
    .option('--keep-temp', 'Keep temporary files after apply')
    .action(async (deltaPath, options) => {
      try {
        if (!existsSync(deltaPath)) {
          logger.error(`Delta patch not found: ${deltaPath}`);
          process.exit(1);
        }

        logger.info(`Applying delta patch: ${deltaPath}...`);

        const deltaEngine = getDeltaEngine();

        let publicKey = null;
        if (options.publicKey) {
          if (!existsSync(options.publicKey)) {
            logger.error(`Public key not found: ${options.publicKey}`);
            process.exit(1);
          }
          publicKey = await readFile(options.publicKey, 'utf-8');
        }

        const result = await deltaEngine.applyDelta(
          deltaPath,
          options.target,
          {
            publicKey,
            currentVersion: options.currentVersion,
            keepTemp: options.keepTemp
          }
        );

        logger.success(`✓ Delta patch applied successfully`);
        console.log(`  Updated from ${result.oldVersion} to ${result.newVersion}`);
        console.log(`  Files changed: ${result.filesChanged}`);

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error applying delta: ${err.message}`);
        process.exit(1);
      }
    });

  // Verify delta
  updateCmd
    .command('verify-delta <deltaPath>')
    .description('Verify delta patch signature')
    .option('--public-key <path>', 'Public key for verification')
    .action(async (deltaPath, options) => {
      try {
        if (!existsSync(deltaPath)) {
          logger.error(`Delta patch not found: ${deltaPath}`);
          process.exit(1);
        }

        if (!options.publicKey || !existsSync(options.publicKey)) {
          logger.error('Public key required for verification');
          process.exit(1);
        }

        logger.info(`Verifying delta patch: ${deltaPath}...`);

        const deltaEngine = getDeltaEngine();
        const publicKey = await readFile(options.publicKey, 'utf-8');

        const isValid = await deltaEngine.verifyDelta(deltaPath, publicKey);

        if (isValid) {
          logger.success('✓ Delta patch signature is valid');
          process.exit(0);
        } else {
          logger.error('✗ Delta patch signature verification failed');
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error verifying delta: ${err.message}`);
        process.exit(1);
      }
    });
}

