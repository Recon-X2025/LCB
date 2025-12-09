/**
 * Compliance Commands
 * CLI commands for data retention and erasure
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { logger } from '../utils/logger.js';
import inquirer from 'inquirer';

export function registerComplianceCommands(program) {
  const complianceCmd = program
    .command('compliance')
    .description('Compliance and privacy tools');
  
  // Retention policies
  complianceCmd
    .command('retention')
    .description('Manage retention policies')
    .action(() => {
      complianceCmd.outputHelp();
    });
  
  // Create retention policy
  complianceCmd
    .command('retention create')
    .description('Create a retention policy')
    .option('-n, --name <name>', 'Policy name')
    .option('-t, --type <type>', 'Resource type')
    .option('-d, --days <days>', 'Retention days', parseInt)
    .option('-s, --schedule <schedule>', 'Schedule (JSON)')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const { getRetentionScheduler } = await import('../../compliance/RetentionScheduler.js');
        const scheduler = getRetentionScheduler();
        await scheduler.initialize();
        
        if (!options.name || !options.type || !options.days) {
          logger.error('✗ Name, type, and days are required');
          process.exit(1);
        }
        
        let schedule = { type: 'daily', time: '02:00' };
        if (options.schedule) {
          schedule = JSON.parse(options.schedule);
        }
        
        const policy = await scheduler.createRetentionPolicy({
          name: options.name,
          resourceType: options.type,
          retentionDays: options.days,
          schedule
        });
        
        if (options.json) {
          console.log(JSON.stringify(policy, null, 2));
        } else {
          logger.success(`✓ Retention policy created: ${policy.id}`);
          console.log(chalk.blue('\nPolicy:'));
          console.log(chalk.gray(`  Name: ${policy.name}`));
          console.log(chalk.gray(`  Resource Type: ${policy.resourceType}`));
          console.log(chalk.gray(`  Retention Days: ${policy.retentionDays}`));
          console.log(chalk.gray(`  Next Run: ${policy.nextRun}`));
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // List retention policies
  complianceCmd
    .command('retention list')
    .description('List retention policies')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const { getRetentionScheduler } = await import('../../compliance/RetentionScheduler.js');
        const scheduler = getRetentionScheduler();
        await scheduler.initialize();
        
        const policies = await scheduler.listRetentionPolicies();
        
        if (options.json) {
          console.log(JSON.stringify(policies, null, 2));
        } else {
          console.log(chalk.blue(`\nRetention Policies (${policies.length})\n`));
          
          if (policies.length === 0) {
            console.log(chalk.gray('  No policies defined'));
          } else {
            for (const policy of policies) {
              const status = policy.enabled ? chalk.green('✓') : chalk.red('✗');
              console.log(`${status} ${policy.name}: ${policy.resourceType} (${policy.retentionDays} days)`);
            }
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Run retention policy
  complianceCmd
    .command('retention run <policyId>')
    .description('Run retention policy manually')
    .option('-d, --dry-run', 'Dry run (no actual deletion)')
    .option('-j, --json', 'Output as JSON')
    .action(async (policyId, options) => {
      try {
        const { getRetentionScheduler } = await import('../../compliance/RetentionScheduler.js');
        const scheduler = getRetentionScheduler();
        await scheduler.initialize();
        
        const result = await scheduler.runPolicy(policyId, options.dryRun);
        
        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          if (result.dryRun) {
            console.log(chalk.blue(`\nDry Run Results\n`));
            console.log(chalk.gray(`Items to purge: ${result.itemsToPurge}`));
            if (result.items && result.items.length > 0) {
              console.log(chalk.blue('\nItems:'));
              for (const item of result.items.slice(0, 10)) {
                console.log(chalk.gray(`  ${item.key} (${item.age} days old)`));
              }
              if (result.items.length > 10) {
                console.log(chalk.gray(`  ... and ${result.items.length - 10} more`));
              }
            }
          } else {
            console.log(chalk.blue(`\nExecution Results\n`));
            console.log(chalk.green(`Purged: ${result.purged}`));
            if (result.failed > 0) {
              console.log(chalk.red(`Failed: ${result.failed}`));
            }
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Erasure commands
  complianceCmd
    .command('erase')
    .description('Data erasure commands')
    .action(() => {
      complianceCmd.outputHelp();
    });
  
  // Erase by pattern
  complianceCmd
    .command('erase pattern <pattern>')
    .description('Erase data by key pattern')
    .option('-d, --dry-run', 'Dry run (no actual deletion)')
    .option('-t, --type <type>', 'Resource type filter')
    .option('-y, --yes', 'Skip confirmation')
    .option('-j, --json', 'Output as JSON')
    .action(async (pattern, options) => {
      try {
        const { getErasureService } = await import('../../compliance/ErasureService.js');
        const erasureService = getErasureService();
        await erasureService.initialize();
        
        if (!options.dryRun && !options.yes) {
          const answer = await inquirer.prompt([{
            type: 'confirm',
            name: 'confirm',
            message: `Are you sure you want to erase data matching pattern "${pattern}"?`,
            default: false
          }]);
          
          if (!answer.confirm) {
            console.log('Erasure cancelled');
            process.exit(0);
          }
        }
        
        const result = await erasureService.eraseByPattern(pattern, {
          dryRun: options.dryRun,
          resourceType: options.type,
          confirm: !options.dryRun
        });
        
        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          if (result.dryRun) {
            console.log(chalk.blue(`\nDry Run Results\n`));
            console.log(chalk.gray(`Keys to erase: ${result.count}`));
            if (result.keys && result.keys.length > 0) {
              for (const key of result.keys.slice(0, 10)) {
                console.log(chalk.gray(`  ${key}`));
              }
              if (result.keys.length > 10) {
                console.log(chalk.gray(`  ... and ${result.keys.length - 10} more`));
              }
            }
          } else {
            console.log(chalk.blue(`\nErasure Results\n`));
            console.log(chalk.green(`Erased: ${result.erased}`));
            if (result.failed > 0) {
              console.log(chalk.red(`Failed: ${result.failed}`));
            }
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Erase by user ID
  complianceCmd
    .command('erase user <userId>')
    .description('Erase all data for a user')
    .option('-d, --dry-run', 'Dry run (no actual deletion)')
    .option('-y, --yes', 'Skip confirmation')
    .option('-j, --json', 'Output as JSON')
    .action(async (userId, options) => {
      try {
        const { getErasureService } = await import('../../compliance/ErasureService.js');
        const erasureService = getErasureService();
        await erasureService.initialize();
        
        if (!options.dryRun && !options.yes) {
          const answer = await inquirer.prompt([{
            type: 'confirm',
            name: 'confirm',
            message: `Are you sure you want to erase all data for user "${userId}"?`,
            default: false
          }]);
          
          if (!answer.confirm) {
            console.log('Erasure cancelled');
            process.exit(0);
          }
        }
        
        const result = await erasureService.eraseByUserId(userId, {
          dryRun: options.dryRun,
          confirm: !options.dryRun
        });
        
        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          if (result.dryRun) {
            console.log(chalk.blue(`\nDry Run Results\n`));
            console.log(chalk.gray(`User: ${result.userId}`));
            console.log(chalk.gray(`Keys to erase: ${result.count}`));
          } else {
            console.log(chalk.blue(`\nErasure Results\n`));
            console.log(chalk.gray(`User: ${result.userId}`));
            console.log(chalk.green(`Erased: ${result.erased}`));
            if (result.failed > 0) {
              console.log(chalk.red(`Failed: ${result.failed}`));
            }
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Erase by tenant
  complianceCmd
    .command('erase tenant <tenant>')
    .description('Erase all data for a tenant')
    .option('-d, --dry-run', 'Dry run (no actual deletion)')
    .option('-y, --yes', 'Skip confirmation')
    .option('-j, --json', 'Output as JSON')
    .action(async (tenant, options) => {
      try {
        const { getErasureService } = await import('../../compliance/ErasureService.js');
        const erasureService = getErasureService();
        await erasureService.initialize();
        
        if (!options.dryRun && !options.yes) {
          const answer = await inquirer.prompt([{
            type: 'confirm',
            name: 'confirm',
            message: `Are you sure you want to erase all data for tenant "${tenant}"?`,
            default: false
          }]);
          
          if (!answer.confirm) {
            console.log('Erasure cancelled');
            process.exit(0);
          }
        }
        
        const result = await erasureService.eraseByTenant(tenant, {
          dryRun: options.dryRun,
          confirm: !options.dryRun
        });
        
        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          if (result.dryRun) {
            console.log(chalk.blue(`\nDry Run Results\n`));
            console.log(chalk.gray(`Tenant: ${result.tenant}`));
            console.log(chalk.gray(`Keys to erase: ${result.count}`));
          } else {
            console.log(chalk.blue(`\nErasure Results\n`));
            console.log(chalk.gray(`Tenant: ${result.tenant}`));
            console.log(chalk.green(`Erased: ${result.erased}`));
            if (result.failed > 0) {
              console.log(chalk.red(`Failed: ${result.failed}`));
            }
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Verify erasure
  complianceCmd
    .command('erase verify <pattern>')
    .description('Verify data erasure')
    .option('-j, --json', 'Output as JSON')
    .action(async (pattern, options) => {
      try {
        const { getErasureService } = await import('../../compliance/ErasureService.js');
        const erasureService = getErasureService();
        await erasureService.initialize();
        
        const result = await erasureService.verifyErasure(pattern);
        
        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          if (result.verified) {
            logger.success(`✓ Erasure verified: No data found matching pattern`);
          } else {
            console.log(chalk.red(`✗ Erasure incomplete: ${result.count} keys remaining`));
            if (result.remainingKeys && result.remainingKeys.length > 0) {
              for (const key of result.remainingKeys.slice(0, 10)) {
                console.log(chalk.gray(`  ${key}`));
              }
            }
          }
        }
        
        process.exit(result.verified ? 0 : 1);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
}

