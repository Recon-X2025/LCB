/**
 * Snapshot Management Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';

export function registerSnapshotCommands(program) {
  const snapshotCmd = program
    .command('snapshot')
    .alias('snap')
    .description('Manage snapshots');

  // Create snapshot
  snapshotCmd
    .command('create <namespace>')
    .description('Create a snapshot for a namespace')
    .option('-n, --name <name>', 'Snapshot name', () => `snapshot-${Date.now()}`)
    .option('--include-kv', 'Include KV store', true)
    .option('--include-queue', 'Include queue data', true)
    .option('--include-functions', 'Include functions', false)
    .option('--include-plugins', 'Include plugins', false)
    .action(async (namespace, options) => {
      try {
        logger.info(`Creating snapshot for namespace: ${namespace}...`);

        const response = await apiRequest('POST', '/api/sync/snapshots/create', {
          name: options.name,
          namespace,
          includeKV: options.includeKv,
          includeQueue: options.includeQueue,
          includeFunctions: options.includeFunctions,
          includePlugins: options.includePlugins
        });

        if (response.success || response.snapshot) {
          const snapshot = response.snapshot || response;
          logger.success(`✓ Snapshot created: ${snapshot.id || snapshot.name}`);
          logger.info(`  Size: ${(snapshot.size / 1024 / 1024).toFixed(2)} MB`);
          logger.info(`  Location: ${snapshot.path || 'N/A'}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to create snapshot: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error creating snapshot: ${err.message}`);
        process.exit(1);
      }
    });

  // List snapshots
  snapshotCmd
    .command('list')
    .description('List all snapshots')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const response = await apiRequest('GET', '/api/sync/snapshots');

        if (options.json) {
          console.log(JSON.stringify(response.snapshots || [], null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n📸 Snapshots\n'));

        if (response.snapshots && response.snapshots.length > 0) {
          for (const snapshot of response.snapshots) {
            const size = snapshot.size ? `${(snapshot.size / 1024 / 1024).toFixed(2)} MB` : 'N/A';
            console.log(`  ${snapshot.id || snapshot.name}`);
            console.log(`    Created: ${snapshot.createdAt || 'N/A'}`);
            console.log(`    Size: ${size}`);
            if (snapshot.description) {
              console.log(`    Description: ${snapshot.description}`);
            }
          }
        } else {
          console.log(chalk.gray('  No snapshots found'));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error listing snapshots: ${err.message}`);
        process.exit(1);
      }
    });

  // Restore snapshot
  snapshotCmd
    .command('restore <name|file>')
    .description('Restore a snapshot by name or file path')
    .option('--dry-run', 'Preview restore without executing', false)
    .action(async (identifier, options) => {
      try {
        if (options.dryRun) {
          logger.info(`Previewing restore of: ${identifier}...`);
        } else {
          logger.info(`Restoring snapshot: ${identifier}...`);
        }

        // Check if it's a file path
        const isFile = identifier.includes('/') || identifier.endsWith('.lcbox');
        
        let snapshotId = identifier;
        if (isFile) {
          // Upload file first
          const uploadResponse = await apiRequest('POST', '/api/sync/snapshots/upload', {
            file: identifier
          });
          snapshotId = uploadResponse.snapshotId || identifier;
        }

        const response = await apiRequest('POST', '/api/sync/snapshots/restore', {
          snapshotId,
          dryRun: options.dryRun
        });

        if (response.success) {
          if (options.dryRun) {
            logger.success('✓ Restore preview complete');
            logger.info(`  Items to restore: ${response.itemsToRestore || 'N/A'}`);
          } else {
            logger.success(`✓ Snapshot restored: ${identifier}`);
          }
          process.exit(0);
        } else {
          logger.error(`✗ Failed to restore snapshot: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error restoring snapshot: ${err.message}`);
        process.exit(1);
      }
    });
}

