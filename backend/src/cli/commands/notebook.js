/**
 * Notebook Commands
 * CLI commands for managing optional notebook runtime
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { logger } from '../utils/logger.js';

export function registerNotebookCommands(program) {
  const notebookCmd = program
    .command('notebook')
    .description('Manage optional notebook runtime (Jupyter-lite)');
  
  // Status
  notebookCmd
    .command('status')
    .description('Get notebook service status')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const { getNotebookService } = await import('../../notebook/NotebookService.js');
        const notebookService = getNotebookService();
        await notebookService.initialize();
        
        const status = await notebookService.getStatus();
        
        if (options.json) {
          console.log(JSON.stringify(status, null, 2));
        } else {
          console.log(chalk.blue('\n📓 Notebook Service Status\n'));
          console.log(chalk.bold('Enabled:'), status.enabled ? chalk.green('Yes') : chalk.red('No'));
          console.log(chalk.bold('Running:'), status.running ? chalk.green('Yes') : chalk.red('No'));
          if (status.enabled) {
            console.log(chalk.bold('Port:'), status.port);
            console.log(chalk.bold('URL:'), status.url);
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Enable
  notebookCmd
    .command('enable')
    .description('Enable notebook service')
    .option('-p, --port <port>', 'Port number', parseInt)
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const { getNotebookService } = await import('../../notebook/NotebookService.js');
        const notebookService = getNotebookService({
          port: options.port
        });
        await notebookService.initialize();
        
        const result = await notebookService.enable();
        
        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          logger.success(`✓ ${result.message}`);
          if (result.url) {
            console.log(chalk.blue(`\nNotebook available at: ${result.url}`));
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Disable
  notebookCmd
    .command('disable')
    .description('Disable notebook service')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const { getNotebookService } = await import('../../notebook/NotebookService.js');
        const notebookService = getNotebookService();
        await notebookService.initialize();
        
        const result = await notebookService.disable();
        
        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          logger.success(`✓ ${result.message}`);
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Config
  notebookCmd
    .command('config')
    .description('Get notebook configuration')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const { getNotebookService } = await import('../../notebook/NotebookService.js');
        const notebookService = getNotebookService();
        await notebookService.initialize();
        
        const config = await notebookService.getConfig();
        
        if (options.json) {
          console.log(JSON.stringify(config, null, 2));
        } else {
          console.log(chalk.blue('\n📓 Notebook Configuration\n'));
          console.log(chalk.bold('Enabled:'), config.enabled ? chalk.green('Yes') : chalk.red('No'));
          console.log(chalk.bold('Port:'), config.port);
          console.log(chalk.bold('Base Path:'), config.basePath);
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
}

