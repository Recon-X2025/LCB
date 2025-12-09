import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';
import { apiRequest } from '../utils.js';

async function getFunctionCode(functionId) {
  const functionPath = join(process.cwd(), 'functions', functionId);
  const codeFile = join(functionPath, 'function.js');
  const pyFile = join(functionPath, 'function.py');
  
  if (existsSync(codeFile)) {
    return await readFile(codeFile, 'utf-8');
  } else if (existsSync(pyFile)) {
    return await readFile(pyFile, 'utf-8');
  }
  
  throw new Error(`Function code not found for ${functionId}`);
}

/**
 * Route operations
 */
export const routeCommands = {
  async add(path, fnName, options) {
    try {
      // First, get the function
      const functionResult = await apiRequest('GET', `/api/compute/functions/${fnName}`);
      const func = functionResult.function;

      // Add HTTP trigger to function
      const triggers = func.triggers || [];
      const newTrigger = {
        type: 'http',
        path,
        method: options.method || 'POST'
      };
      
      // Check if trigger already exists
      const exists = triggers.some(t => t.type === 'http' && t.path === path && t.method === (options.method || 'POST'));
      if (exists) {
        console.log(chalk.yellow(`⚠ Route already exists: ${options.method || 'POST'} ${path}`));
        return;
      }

      triggers.push(newTrigger);

      // Get function code and update function
      const code = await getFunctionCode(fnName);
      
      await apiRequest('POST', `/api/compute/functions`, {
        id: fnName,
        language: func.language,
        code,
        triggers,
        resourceLimits: func.resourceLimits || {}
      });

      console.log(chalk.green(`✓ Route added: ${options.method || 'POST'} ${path} → ${fnName}`));
      console.log(chalk.gray(`  Access at: http://localhost:3001/api/compute/trigger/http${path}`));
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async list() {
    try {
      const result = await apiRequest('GET', `/api/compute/triggers`);
      const triggers = result.triggers || {};
      const httpTriggers = triggers.http || [];
      
      if (httpTriggers.length === 0) {
        console.log(chalk.yellow('No routes configured'));
        return;
      }

      console.log(chalk.blue('Routes:'));
      httpTriggers.forEach(trigger => {
        console.log(`  ${trigger.method} ${trigger.path} → ${trigger.functionId}`);
      });
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  }
};

