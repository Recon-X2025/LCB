/**
 * Federation Management Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';

export function registerFederationCommands(program) {
  const federationCmd = program
    .command('federation')
    .alias('fed')
    .description('Manage multi-region federation');

  // Add federated region
  federationCmd
    .command('add <url>')
    .description('Add a federated region')
    .option('--region-id <id>', 'Region ID (optional)')
    .action(async (url, options) => {
      try {
        logger.info(`Adding federated region: ${url}...`);

        const response = await apiRequest('POST', '/api/federation/regions', {
          url,
          regionId: options.regionId
        });

        if (response.success) {
          logger.success(`✓ Successfully added federated region`);
          logger.info(`  Region ID: ${response.region.id}`);
          logger.info(`  URL: ${response.region.url}`);
          logger.info(`  Status: ${response.region.status}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to add federated region: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error adding federated region: ${err.message}`);
        process.exit(1);
      }
    });

  // List federated regions
  federationCmd
    .command('list')
    .description('List all federated regions')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const response = await apiRequest('GET', '/api/federation/regions');

        if (options.json) {
          console.log(JSON.stringify(response.regions || [], null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n🌍 Federated Regions\n'));

        if (response.regions && response.regions.length > 0) {
          for (const region of response.regions) {
            const statusColor = region.status === 'connected' ? chalk.green : chalk.red;
            console.log(`  ${region.id}`);
            console.log(`    URL: ${region.url}`);
            console.log(`    Status: ${statusColor(region.status)}`);
            console.log(`    Connected: ${region.connectedAt || 'N/A'}`);
            if (region.capabilities && region.capabilities.length > 0) {
              console.log(`    Capabilities: ${region.capabilities.join(', ')}`);
            }
          }
        } else {
          console.log(chalk.gray('  No federated regions found'));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error listing federated regions: ${err.message}`);
        process.exit(1);
      }
    });

  // Remove federated region
  federationCmd
    .command('remove <region-id>')
    .description('Remove a federated region')
    .action(async (regionId) => {
      try {
        logger.info(`Removing federated region: ${regionId}...`);

        const response = await apiRequest('DELETE', `/api/federation/regions/${regionId}`);

        if (response.success) {
          logger.success(`✓ Successfully removed federated region: ${regionId}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to remove federated region: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error removing federated region: ${err.message}`);
        process.exit(1);
      }
    });

  // List public resources
  federationCmd
    .command('catalog')
    .description('List public resources in catalog')
    .option('--type <type>', 'Filter by type (function, plugin, api)')
    .option('--remote', 'Include remote resources')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const params = new URLSearchParams();
        if (options.type) params.append('type', options.type);
        if (options.remote) params.append('remote', 'true');

        const response = await apiRequest('GET', `/api/federation/catalog?${params.toString()}`);

        if (options.json) {
          console.log(JSON.stringify(response.resources || [], null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n📚 Public Resource Catalog\n'));

        if (response.resources && response.resources.length > 0) {
          for (const resource of response.resources) {
            const regionLabel = resource.remoteRegion ? chalk.gray(`[${resource.remoteRegion}]`) : chalk.green('[Local]');
            console.log(`  ${regionLabel} ${resource.id}`);
            console.log(`    Type: ${resource.type}`);
            console.log(`    Name: ${resource.name || 'N/A'}`);
            if (resource.description) {
              console.log(`    Description: ${resource.description}`);
            }
          }
        } else {
          console.log(chalk.gray('  No public resources found'));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error listing catalog: ${err.message}`);
        process.exit(1);
      }
    });

  // Message relay stats
  federationCmd
    .command('relay-stats')
    .description('Show message relay statistics')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const response = await apiRequest('GET', '/api/federation/relay/stats');

        if (options.json) {
          console.log(JSON.stringify(response.stats || {}, null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n📨 Message Relay Statistics\n'));

        const stats = response.stats || {};
        console.log(`  Total Messages: ${stats.total || 0}`);
        console.log(`  Pending: ${stats.pending || 0}`);
        console.log(`  Retrying: ${stats.retrying || 0}`);
        console.log(`  Delivered: ${stats.delivered || 0}`);
        console.log(`  Failed: ${stats.failed || 0}`);
        console.log(`  Expired: ${stats.expired || 0}`);

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error getting relay stats: ${err.message}`);
        process.exit(1);
      }
    });
}

