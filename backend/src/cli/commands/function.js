import { readFile, existsSync } from 'fs/promises';
import chalk from 'chalk';
import { join } from 'path';
import { apiRequest } from '../utils.js';

/**
 * Function operations
 */
export const functionCommands = {
  async create(name, options) {
    try {
      let code = '';
      
      if (options.file) {
        if (!existsSync(options.file)) {
          console.error(chalk.red(`✗ File not found: ${options.file}`));
          process.exit(1);
        }
        code = await readFile(options.file, 'utf-8');
      } else {
        // Interactive mode - would use inquirer in production
        console.log(chalk.yellow('⚠ File path required. Use -f or --file option'));
        process.exit(1);
      }

      const result = await apiRequest('POST', `/api/compute/functions`, {
        id: name,
        language: options.language || 'javascript',
        code,
        triggers: [],
        resourceLimits: {
          cpuPercent: 50,
          memoryMB: 128
        }
      });

      console.log(chalk.green(`✓ Function '${name}' created successfully`));
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async list() {
    try {
      const result = await apiRequest('GET', `/api/compute/functions`);
      const functions = result.functions || [];
      
      if (functions.length === 0) {
        console.log(chalk.yellow('No functions found'));
        return;
      }

      console.log(chalk.blue('Functions:'));
      functions.forEach(fn => {
        console.log(`  • ${fn.id} (${fn.language})`);
      });
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async deploy(name) {
    try {
      // Deploy is essentially the same as create/update
      console.log(chalk.blue(`Deploying function '${name}'...`));
      
      const functionPath = join(process.cwd(), 'functions', name);
      const codeFile = join(functionPath, 'function.js');
      
      if (!existsSync(codeFile)) {
        console.error(chalk.red(`✗ Function code not found: ${codeFile}`));
        process.exit(1);
      }

      const code = await readFile(codeFile, 'utf-8');
      const configFile = join(functionPath, 'config.json');
      let config = {};
      
      if (existsSync(configFile)) {
        const configContent = await readFile(configFile, 'utf-8');
        config = JSON.parse(configContent);
      }

      const result = await apiRequest('POST', `/api/compute/functions`, {
        id: name,
        language: config.language || 'javascript',
        code,
        triggers: config.triggers || [],
        resourceLimits: config.resourceLimits || {}
      });

      console.log(chalk.green(`✓ Function '${name}' deployed successfully`));
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async logs(name, options) {
    try {
      const result = await apiRequest('GET', `/api/functions/logs?functionName=${name}&limit=${options.lines || 100}`);
      const logs = result.logs || [];
      
      if (logs.length === 0) {
        console.log(chalk.yellow(`No logs found for function '${name}'`));
        return;
      }

      console.log(chalk.blue(`Logs for function '${name}':\n`));
      logs.forEach(log => {
        const timestamp = new Date(log.timestamp).toLocaleString();
        const status = log.error ? chalk.red('ERROR') : chalk.green('SUCCESS');
        console.log(`${chalk.gray(timestamp)} ${status}`);
        if (log.error) {
          console.log(chalk.red(`  ${log.error.message}`));
        }
        if (log.logs && log.logs.length > 0) {
          log.logs.forEach(l => {
            const level = l.type === 'error' ? chalk.red : chalk.gray;
            console.log(level(`  ${l.message}`));
          });
        }
        console.log('');
      });
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  }
};

