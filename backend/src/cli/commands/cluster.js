/**
 * Cluster Management Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';

export function registerClusterCommands(program) {
  // Join cluster
  program
    .command('join <ip>')
    .description('Join a cluster at the specified IP address')
    .option('-p, --port <port>', 'Cluster port', '8889')
    .action(async (ip, options) => {
      try {
        logger.info(`Joining cluster at ${ip}:${options.port}...`);

        const response = await apiRequest('POST', '/api/cluster/join', {
          address: `${ip}:${options.port}`
        });

        if (response.success) {
          logger.success(`✓ Successfully joined cluster`);
          logger.info(`  Node ID: ${response.nodeId || 'unknown'}`);
          logger.info(`  Leader: ${response.leader || 'unknown'}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to join cluster: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error joining cluster: ${err.message}`);
        process.exit(1);
      }
    });

  // Leave cluster
  program
    .command('leave')
    .description('Leave the current cluster')
    .action(async () => {
      try {
        logger.info('Leaving cluster...');

        const response = await apiRequest('POST', '/api/cluster/leave');

        if (response.success) {
          logger.success('✓ Successfully left cluster');
          process.exit(0);
        } else {
          logger.error(`✗ Failed to leave cluster: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error leaving cluster: ${err.message}`);
        process.exit(1);
      }
    });
}

