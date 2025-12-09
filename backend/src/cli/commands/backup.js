/**
 * Backup Commands
 * Phase 65: Data Backup & Disaster Recovery
 */

import { logger } from '../utils/logger.js';
import chalk from 'chalk';

export function registerBackupCommands(program) {
  const backupCmd = program.command('backup').description('Backup management');
  
  backupCmd.command('create').option('-n, --name <name>', 'Backup name').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getBackupManager } = await import('../../backup/BackupManager.js');
      const backup = getBackupManager();
      await backup.initialize();
      const result = await backup.createBackup({ name: options.name });
      if (options.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        logger.success(`✓ Backup created: ${result.id}`);
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  backupCmd.command('list').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getBackupManager } = await import('../../backup/BackupManager.js');
      const backup = getBackupManager();
      await backup.initialize();
      const backups = await backup.listBackups();
      if (options.json) {
        console.log(JSON.stringify(backups, null, 2));
      } else {
        console.log(chalk.blue(`\nBackups (${backups.length})\n`));
        for (const b of backups) {
          console.log(`${b.id}: ${b.name} (${b.status})`);
        }
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  backupCmd.command('rpo-rto').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getBackupManager } = await import('../../backup/BackupManager.js');
      const backup = getBackupManager();
      await backup.initialize();
      const rpo = await backup.getRPO();
      const rto = await backup.getRTO();
      if (options.json) {
        console.log(JSON.stringify({ rpo, rto }, null, 2));
      } else {
        console.log(chalk.blue('\nRecovery Objectives\n'));
        console.log(chalk.bold('RPO:'), rpo.rpo ? `${rpo.rpo.toFixed(2)} hours` : 'N/A');
        console.log(chalk.bold('RTO:'), `${rto.rto} hours`);
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
}
