/**
 * Tenant Commands
 * CLI commands for managing tenants (Phase 61)
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { logger } from '../utils/logger.js';

export function registerTenantCommands(program) {
  const tenantCmd = program
    .command('tenant')
    .description('Manage tenants (Phase 61: Multi-Tenancy Enhancement)');
  
  // Create tenant
  tenantCmd
    .command('create <tenantId>')
    .description('Create a new tenant')
    .option('-n, --name <name>', 'Tenant name')
    .option('-d, --description <description>', 'Tenant description')
    .option('-l, --isolation <level>', 'Isolation level (standard/enhanced/strict)', 'standard')
    .option('-p, --plan <plan>', 'Billing plan (free/pro/team/enterprise)', 'free')
    .option('-j, --json', 'Output as JSON')
    .action(async (tenantId, options) => {
      try {
        const { getTenantManager } = await import('../../tenancy/TenantManager.js');
        const tenantManager = getTenantManager();
        await tenantManager.initialize();
        
        if (!options.name) {
          logger.error('✗ Tenant name is required (--name)');
          process.exit(1);
        }
        
        const tenant = await tenantManager.createTenant({
          id: tenantId,
          name: options.name,
          description: options.description || '',
          isolationLevel: options.isolation,
          billingPlan: options.plan
        });
        
        if (options.json) {
          console.log(JSON.stringify(tenant, null, 2));
        } else {
          logger.success(`✓ Tenant created: ${tenant.id}`);
          console.log(chalk.blue('\nTenant:'));
          console.log(chalk.gray(`  ID: ${tenant.id}`));
          console.log(chalk.gray(`  Name: ${tenant.name}`));
          console.log(chalk.gray(`  Isolation: ${tenant.isolationLevel}`));
          console.log(chalk.gray(`  Plan: ${tenant.billingPlan}`));
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // List tenants
  tenantCmd
    .command('list')
    .description('List all tenants')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const { getTenantManager } = await import('../../tenancy/TenantManager.js');
        const tenantManager = getTenantManager();
        await tenantManager.initialize();
        
        const tenants = await tenantManager.listTenants();
        
        if (options.json) {
          console.log(JSON.stringify(tenants, null, 2));
        } else {
          console.log(chalk.blue(`\nTenants (${tenants.length})\n`));
          
          if (tenants.length === 0) {
            console.log(chalk.gray('  No tenants found'));
          } else {
            for (const tenant of tenants) {
              const status = tenant.enabled ? chalk.green('✓') : chalk.red('✗');
              console.log(`${status} ${tenant.id}: ${tenant.name} (${tenant.billingPlan})`);
            }
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Get tenant
  tenantCmd
    .command('get <tenantId>')
    .description('Get tenant details')
    .option('-j, --json', 'Output as JSON')
    .action(async (tenantId, options) => {
      try {
        const { getTenantManager } = await import('../../tenancy/TenantManager.js');
        const tenantManager = getTenantManager();
        await tenantManager.initialize();
        
        const tenant = await tenantManager.getTenant(tenantId);
        
        if (!tenant) {
          logger.error(`✗ Tenant ${tenantId} not found`);
          process.exit(1);
        }
        
        if (options.json) {
          console.log(JSON.stringify(tenant, null, 2));
        } else {
          console.log(chalk.blue(`\nTenant: ${tenant.id}\n`));
          console.log(chalk.gray(`  Name: ${tenant.name}`));
          console.log(chalk.gray(`  Description: ${tenant.description || 'N/A'}`));
          console.log(chalk.gray(`  Enabled: ${tenant.enabled ? 'Yes' : 'No'}`));
          console.log(chalk.gray(`  Isolation: ${tenant.isolationLevel}`));
          console.log(chalk.gray(`  Plan: ${tenant.billingPlan}`));
          console.log(chalk.gray(`  Created: ${tenant.createdAt}`));
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Get quota
  tenantCmd
    .command('quota <tenantId>')
    .description('Get tenant quota usage')
    .option('-j, --json', 'Output as JSON')
    .action(async (tenantId, options) => {
      try {
        const { getTenantManager } = await import('../../tenancy/TenantManager.js');
        const tenantManager = getTenantManager();
        await tenantManager.initialize();
        
        const statistics = await tenantManager.getTenantStatistics(tenantId);
        
        if (options.json) {
          console.log(JSON.stringify(statistics, null, 2));
        } else {
          console.log(chalk.blue(`\nQuota Usage: ${tenantId}\n`));
          for (const [resource, usage] of Object.entries(statistics.usage)) {
            const percentage = parseFloat(usage.percentage);
            const color = percentage > 90 ? chalk.red : percentage > 70 ? chalk.yellow : chalk.green;
            console.log(color(`${resource}: ${usage.used} / ${usage.limit} (${usage.percentage}%)`));
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Get billing
  tenantCmd
    .command('billing <tenantId>')
    .description('Get tenant billing summary')
    .option('-j, --json', 'Output as JSON')
    .action(async (tenantId, options) => {
      try {
        const { getTenantBilling } = await import('../../tenancy/TenantBilling.js');
        const tenantBilling = getTenantBilling();
        await tenantBilling.initialize();
        
        const summary = await tenantBilling.getBillingSummary(tenantId);
        
        if (options.json) {
          console.log(JSON.stringify(summary, null, 2));
        } else {
          console.log(chalk.blue(`\nBilling Summary: ${tenantId}\n`));
          console.log(chalk.gray(`  Plan: ${summary.plan}`));
          console.log(chalk.gray(`  Base Cost: $${summary.cost.baseCost}`));
          console.log(chalk.gray(`  Overage: $${summary.cost.totalOverage.toFixed(2)}`));
          console.log(chalk.gray(`  Total: $${summary.cost.totalCost.toFixed(2)}`));
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
}

