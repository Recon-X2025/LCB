/**
 * Package management commands
 */

import chalk from 'chalk';
import { apiRequest } from '../utils.js';
import { resolve } from 'path';

/**
 * Package operations
 */
export const packageCommands = {
  async install(path) {
    try {
      // Resolve absolute path
      const absolutePath = resolve(path);
      
      console.log(chalk.blue(`Installing package from: ${absolutePath}`));
      
      const result = await apiRequest('POST', '/api/packages/install', {
        path: absolutePath
      });
      
      if (result.success) {
        const pkg = result.package;
        console.log(chalk.green(`✓ Package installed: ${pkg.name} v${pkg.version}`));
        console.log(chalk.gray(`  Exports:`));
        if (pkg.exports.lib?.length > 0) {
          console.log(chalk.gray(`    - ${pkg.exports.lib.length} lib modules`));
        }
        if (pkg.exports.functions?.length > 0) {
          console.log(chalk.gray(`    - ${pkg.exports.functions.length} functions`));
        }
        if (pkg.exports.widgets?.length > 0) {
          console.log(chalk.gray(`    - ${pkg.exports.widgets.length} widgets`));
        }
        if (pkg.exports.routes?.length > 0) {
          console.log(chalk.gray(`    - ${pkg.exports.routes.length} routes`));
        }
      } else {
        console.error(chalk.red(`✗ Failed to install package: ${result.error || 'Unknown error'}`));
        process.exit(1);
      }
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async remove(name) {
    try {
      console.log(chalk.blue(`Removing package: ${name}`));
      
      const result = await apiRequest('POST', '/api/packages/remove', {
        name
      });
      
      if (result.success) {
        console.log(chalk.green(`✓ Package removed: ${name}`));
      } else {
        console.error(chalk.red(`✗ Failed to remove package: ${result.error || 'Unknown error'}`));
        process.exit(1);
      }
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async list() {
    try {
      const result = await apiRequest('GET', '/api/packages');
      
      if (result.packages && result.packages.length > 0) {
        console.log(chalk.blue(`\nInstalled Packages (${result.count}):\n`));
        
        for (const pkg of result.packages) {
          const status = pkg.enabled ? chalk.green('✓ enabled') : chalk.yellow('○ disabled');
          console.log(`  ${chalk.bold(pkg.name)} ${chalk.gray(`v${pkg.version}`)} ${status}`);
          if (pkg.description) {
            console.log(chalk.gray(`    ${pkg.description}`));
          }
          const exports = [];
          if (pkg.exports.lib?.length > 0) exports.push(`${pkg.exports.lib.length} lib`);
          if (pkg.exports.functions?.length > 0) exports.push(`${pkg.exports.functions.length} functions`);
          if (pkg.exports.widgets?.length > 0) exports.push(`${pkg.exports.widgets.length} widgets`);
          if (pkg.exports.routes?.length > 0) exports.push(`${pkg.exports.routes.length} routes`);
          if (exports.length > 0) {
            console.log(chalk.gray(`    Exports: ${exports.join(', ')}`));
          }
          console.log();
        }
      } else {
        console.log(chalk.yellow('No packages installed.'));
      }
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  }
};

