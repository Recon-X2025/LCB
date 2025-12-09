/**
 * Security Commands
 * Phase 64: Advanced Security Hardening
 */

import { logger } from '../utils/logger.js';
import chalk from 'chalk';

export function registerSecurityCommands(program) {
  const securityCmd = program.command('security').description('Security management');
  
  securityCmd.command('status').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getSecurityHardening } = await import('../../security/SecurityHardening.js');
      const security = getSecurityHardening();
      await security.initialize();
      const status = await security.getSecurityStatus();
      if (options.json) {
        console.log(JSON.stringify(status, null, 2));
      } else {
        console.log(chalk.blue('\nSecurity Status\n'));
        console.log(chalk.bold('Zero-Trust:'), status.zeroTrust?.enabled ? chalk.green('Enabled') : chalk.red('Disabled'));
        console.log(chalk.bold('mTLS:'), status.mtls?.enabled ? chalk.green('Enabled') : chalk.red('Disabled'));
        console.log(chalk.bold('Last Audit:'), status.lastAudit || 'Never');
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  securityCmd.command('enable-zero-trust').action(async () => {
    try {
      const { getSecurityHardening } = await import('../../security/SecurityHardening.js');
      const security = getSecurityHardening();
      await security.initialize();
      const result = await security.enableZeroTrust();
      logger.success(`✓ ${result.message}`);
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  securityCmd.command('enable-mtls').action(async () => {
    try {
      const { getSecurityHardening } = await import('../../security/SecurityHardening.js');
      const security = getSecurityHardening();
      await security.initialize();
      const result = await security.enableMTLS();
      logger.success(`✓ ${result.message}`);
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  securityCmd.command('audit').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getSecurityHardening } = await import('../../security/SecurityHardening.js');
      const security = getSecurityHardening();
      await security.initialize();
      const audit = await security.runSecurityAudit();
      if (options.json) {
        console.log(JSON.stringify(audit, null, 2));
      } else {
        console.log(chalk.blue('\nSecurity Audit\n'));
        console.log(chalk.bold('Score:'), audit.score);
        console.log(chalk.bold('Issues:'), audit.issues.length);
        for (const issue of audit.issues) {
          const color = issue.severity === 'high' ? chalk.red : issue.severity === 'medium' ? chalk.yellow : chalk.blue;
          console.log(color(`  ${issue.severity}: ${issue.description}`));
        }
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
}

