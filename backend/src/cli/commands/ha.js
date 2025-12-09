/**
 * HA Commands
 * Phase 62: High Availability & Failover
 */

import { logger } from '../utils/logger.js';
import chalk from 'chalk';

export function registerHACommands(program) {
  const haCmd = program.command('ha').description('High Availability management');
  
  haCmd.command('status').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getHAManager } = await import('../../ha/HighAvailabilityManager.js');
      const ha = getHAManager();
      await ha.initialize();
      const status = await ha.getStatus();
      if (options.json) {
        console.log(JSON.stringify(status, null, 2));
      } else {
        console.log(chalk.blue('\nHA Status\n'));
        console.log(chalk.bold('Mode:'), status.mode);
        console.log(chalk.bold('Active:'), status.isActive ? chalk.green('Yes') : chalk.red('No'));
        console.log(chalk.bold('Healthy:'), status.isHealthy ? chalk.green('Yes') : chalk.red('No'));
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  haCmd.command('activate').action(async () => {
    try {
      const { getHAManager } = await import('../../ha/HighAvailabilityManager.js');
      const ha = getHAManager();
      await ha.initialize();
      const result = await ha.activate();
      logger.success(`✓ ${result.message}`);
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  haCmd.command('deactivate').action(async () => {
    try {
      const { getHAManager } = await import('../../ha/HighAvailabilityManager.js');
      const ha = getHAManager();
      await ha.initialize();
      const result = await ha.deactivate();
      logger.success(`✓ ${result.message}`);
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
}

