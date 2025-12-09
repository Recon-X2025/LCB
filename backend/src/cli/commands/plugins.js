/**
 * Plugin Management Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { getBundleInstaller } from '../../plugins/BundleInstaller.js';

export function registerPluginCommands(program) {
  const pluginCmd = program
    .command('plugin')
    .alias('plugins')
    .description('Manage plugins');

  // Install plugin
  pluginCmd
    .command('install <path|url>')
    .description('Install a plugin from path or URL')
    .option('-t, --tenant <tenant>', 'Tenant ID', 'default')
    .action(async (source, options) => {
      try {
        logger.info(`Installing plugin from ${source}...`);

        // Check if it's a local path
        if (existsSync(source)) {
          const pluginData = await readFile(source, 'utf-8');
          const response = await apiRequest('POST', '/api/plugins/install', {
            source,
            tenant: options.tenant,
            data: pluginData
          });

          if (response.success) {
            logger.success(`✓ Plugin installed: ${response.plugin?.id || 'unknown'}`);
            process.exit(0);
          } else {
            logger.error(`✗ Failed to install plugin: ${response.error || 'Unknown error'}`);
            process.exit(1);
          }
        } else {
          // Assume it's a URL
          const response = await apiRequest('POST', '/api/plugins/install', {
            source,
            tenant: options.tenant
          });

          if (response.success) {
            logger.success(`✓ Plugin installed: ${response.plugin?.id || 'unknown'}`);
            process.exit(0);
          } else {
            logger.error(`✗ Failed to install plugin: ${response.error || 'Unknown error'}`);
            process.exit(1);
          }
        }
      } catch (err) {
        logger.error(`✗ Error installing plugin: ${err.message}`);
        process.exit(1);
      }
    });

  // List plugins
  pluginCmd
    .command('list')
    .description('List all installed plugins')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const response = await apiRequest('GET', '/api/plugins');

        if (options.json) {
          console.log(JSON.stringify(response.plugins || [], null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n📦 Installed Plugins\n'));

        if (response.plugins && response.plugins.length > 0) {
          for (const plugin of response.plugins) {
            const statusIcon = plugin.enabled ? chalk.green('●') : chalk.gray('○');
            const statusText = plugin.enabled ? chalk.green('enabled') : chalk.gray('disabled');
            console.log(`  ${statusIcon} ${plugin.id} (v${plugin.version}): ${statusText}`);
            if (plugin.description) {
              console.log(`      ${chalk.gray(plugin.description)}`);
            }
          }
        } else {
          console.log(chalk.gray('  No plugins installed'));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error listing plugins: ${err.message}`);
        process.exit(1);
      }
    });

  // Enable plugin
  pluginCmd
    .command('enable <id>')
    .description('Enable a plugin')
    .action(async (id) => {
      try {
        logger.info(`Enabling plugin: ${id}...`);

        const response = await apiRequest('POST', `/api/plugins/${id}/enable`);

        if (response.success) {
          logger.success(`✓ Plugin enabled: ${id}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to enable plugin: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error enabling plugin: ${err.message}`);
        process.exit(1);
      }
    });

  // Disable plugin
  pluginCmd
    .command('disable <id>')
    .description('Disable a plugin')
    .action(async (id) => {
      try {
        logger.info(`Disabling plugin: ${id}...`);

        const response = await apiRequest('POST', `/api/plugins/${id}/disable`);

        if (response.success) {
          logger.success(`✓ Plugin disabled: ${id}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to disable plugin: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error disabling plugin: ${err.message}`);
        process.exit(1);
      }
    });

  // Install from bundle
  pluginCmd
    .command('install-bundle <path>')
    .description('Install plugin from signed offline bundle (.lcpkg)')
    .option('--skip-signature', 'Skip signature verification')
    .option('--allow-unsigned', 'Allow unsigned bundles')
    .action(async (bundlePath, options) => {
      try {
        logger.info(`Installing plugin from bundle: ${bundlePath}...`);

        if (!existsSync(bundlePath)) {
          logger.error(`✗ Bundle file not found: ${bundlePath}`);
          process.exit(1);
        }

        const installer = getBundleInstaller();
        await installer.initialize();

        const result = await installer.installFromBundle(bundlePath, {
          skipSignatureVerification: options.skipSignature || false,
          allowUnsigned: options.allowUnsigned || false
        });

        logger.success(`✓ Plugin installed: ${result.pluginId}`);
        console.log(chalk.blue('\n📦 Plugin Details\n'));
        console.log(`  ID: ${result.pluginId}`);
        console.log(`  Name: ${result.manifest.name}`);
        console.log(`  Version: ${result.manifest.version}`);
        
        if (result.manifest.edgeCompatibility) {
          console.log(chalk.green(`  ✓ Edge compatible`));
        }

        if (result.manifest.permissions) {
          console.log(chalk.yellow(`  Permissions: ${JSON.stringify(result.manifest.permissions)}`));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error installing bundle: ${err.message}`);
        process.exit(1);
      }
    });
}

