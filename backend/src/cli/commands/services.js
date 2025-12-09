/**
 * Service Management Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';

export function registerServiceCommands(program) {
  // Start command (top-level)
  program
    .command('start')
    .description('Start one or more services')
    .option('-s, --services <services>', 'Comma-separated service IDs or "all"', 'all')
    .action(async (options) => {
      try {
        logger.info('Starting services...');
        
        const serviceList = options.services === 'all' 
          ? 'all' 
          : options.services.split(',').map(s => s.trim());

        const response = await apiRequest('POST', '/api/services/start', {
          services: serviceList
        });

        if (response.success) {
          logger.success(`✓ Services started: ${serviceList === 'all' ? 'all' : serviceList.join(', ')}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to start services: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error starting services: ${err.message}`);
        process.exit(1);
      }
    });

  // Stop command (top-level)
  program
    .command('stop')
    .description('Stop one or more services')
    .option('-s, --services <services>', 'Comma-separated service IDs or "all"', 'all')
    .action(async (options) => {
      try {
        logger.info('Stopping services...');
        
        const serviceList = options.services === 'all' 
          ? 'all' 
          : options.services.split(',').map(s => s.trim());

        const response = await apiRequest('POST', '/api/services/stop', {
          services: serviceList
        });

        if (response.success) {
          logger.success(`✓ Services stopped: ${serviceList === 'all' ? 'all' : serviceList.join(', ')}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to stop services: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error stopping services: ${err.message}`);
        process.exit(1);
      }
    });

  // Status
  program
    .command('status')
    .description('Show status of all services and system')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const status = await apiRequest('GET', '/api/services');
        const systemStatus = await apiRequest('GET', '/api/monitoring/system').catch(() => null);

        if (options.json) {
          console.log(JSON.stringify({ services: status, system: systemStatus }, null, 2));
          process.exit(0);
        }

        // Pretty print status
        console.log(chalk.blue('\n📊 Service Status\n'));
        
        if (status.services) {
          for (const service of status.services) {
            const statusIcon = service.running ? chalk.green('●') : chalk.red('○');
            const statusText = service.running ? chalk.green('running') : chalk.red('stopped');
            console.log(`  ${statusIcon} ${service.id}: ${statusText}`);
          }
        }

        if (systemStatus) {
          console.log(chalk.blue('\n💻 System Status\n'));
          console.log(`  CPU: ${systemStatus.cpu?.usage?.toFixed(1) || 0}%`);
          console.log(`  Memory: ${(systemStatus.memory?.used / 1024 / 1024).toFixed(0)}MB / ${(systemStatus.memory?.total / 1024 / 1024).toFixed(0)}MB`);
          console.log(`  Uptime: ${(systemStatus.uptime / 3600).toFixed(1)} hours`);
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error getting status: ${err.message}`);
        process.exit(1);
      }
    });
}
