/**
 * Beta Program Commands
 * Phase 68: Beta Program Launch
 */

import { logger } from '../utils/logger.js';
import chalk from 'chalk';

export function registerBetaCommands(program) {
  const betaCmd = program.command('beta').description('Beta program management');
  
  betaCmd.command('register').option('-e, --email <email>', 'Email').option('-n, --name <name>', 'Name').action(async (options) => {
    try {
      const { getBetaProgram } = await import('../../beta/BetaProgram.js');
      const beta = getBetaProgram();
      await beta.initialize();
      const user = await beta.registerBetaUser({
        email: options.email,
        name: options.name
      });
      logger.success(`✓ Beta user registered: ${user.userId}`);
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  betaCmd.command('list').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getBetaProgram } = await import('../../beta/BetaProgram.js');
      const beta = getBetaProgram();
      await beta.initialize();
      const users = await beta.listBetaUsers();
      if (options.json) {
        console.log(JSON.stringify(users, null, 2));
      } else {
        console.log(chalk.blue(`\nBeta Users (${users.length})\n`));
        for (const user of users) {
          console.log(`${user.userId}: ${user.email} (${user.status})`);
        }
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  betaCmd.command('stats').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getBetaProgram } = await import('../../beta/BetaProgram.js');
      const beta = getBetaProgram();
      await beta.initialize();
      const stats = await beta.getStatistics();
      if (options.json) {
        console.log(JSON.stringify(stats, null, 2));
      } else {
        console.log(chalk.blue('\nBeta Program Statistics\n'));
        console.log(chalk.bold('Total Users:'), stats.totalUsers);
        console.log(chalk.bold('Active Users:'), stats.activeUsers);
        console.log(chalk.bold('Feedback Count:'), stats.feedbackCount);
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
}

