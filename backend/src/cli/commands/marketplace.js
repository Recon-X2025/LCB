/**
 * Marketplace Commands
 * Phase 72: Plugin Marketplace
 */

import { logger } from '../utils/logger.js';
import chalk from 'chalk';

export function registerMarketplaceCommands(program) {
  const marketplaceCmd = program.command('marketplace').description('Plugin marketplace');
  
  marketplaceCmd.command('list').option('-j, --json', 'JSON output').option('-c, --category <category>', 'Filter by category').action(async (options) => {
    try {
      const { getPluginMarketplace } = await import('../../marketplace/PluginMarketplace.js');
      const marketplace = getPluginMarketplace();
      await marketplace.initialize();
      const filters = options.category ? { category: options.category } : {};
      const plugins = await marketplace.listPlugins(filters);
      if (options.json) {
        console.log(JSON.stringify(plugins, null, 2));
      } else {
        console.log(chalk.blue(`\nPlugins (${plugins.length})\n`));
        for (const plugin of plugins) {
          console.log(`${plugin.id}: ${plugin.name} v${plugin.version}`);
        }
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  marketplaceCmd.command('publish').option('-i, --id <id>', 'Plugin ID').option('-n, --name <name>', 'Plugin name').option('-v, --version <version>', 'Version').action(async (options) => {
    try {
      const { getPluginMarketplace } = await import('../../marketplace/PluginMarketplace.js');
      const marketplace = getPluginMarketplace();
      await marketplace.initialize();
      const plugin = await marketplace.publishPlugin({
        id: options.id,
        name: options.name,
        version: options.version
      });
      logger.success(`✓ Plugin published: ${plugin.id}`);
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
}

