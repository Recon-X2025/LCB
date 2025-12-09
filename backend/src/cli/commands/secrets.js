/**
 * Secret Management Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';
import readline from 'readline';

export function registerSecretCommands(program) {
  const secretCmd = program
    .command('secret')
    .alias('secrets')
    .description('Manage secrets');

  // Create secret
  secretCmd
    .command('create')
    .description('Create a new secret')
    .requiredOption('-n, --name <name>', 'Secret name/key')
    .option('-v, --value <value>', 'Secret value (if not provided, will prompt)')
    .option('-p, --policy <policy>', 'Rotation policy', 'manual')
    .option('-d, --description <description>', 'Secret description')
    .action(async (options) => {
      try {
        let value = options.value;

        // Prompt for value if not provided
        if (!value) {
          value = await promptSecret('Enter secret value: ');
        }

        logger.info(`Creating secret: ${options.name}...`);

        const response = await apiRequest('POST', '/api/secrets', {
          key: options.name,
          value,
          description: options.description,
          rotationPolicy: options.policy
        });

        if (response.success || response.secret) {
          logger.success(`✓ Secret created: ${options.name}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to create secret: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error creating secret: ${err.message}`);
        process.exit(1);
      }
    });

  // Rotate secret
  secretCmd
    .command('rotate <name>')
    .description('Rotate a secret')
    .option('-v, --value <value>', 'New secret value (if not provided, will generate)')
    .action(async (name, options) => {
      try {
        logger.info(`Rotating secret: ${name}...`);

        const response = await apiRequest('POST', `/api/secrets/${name}/rotate`, {
          value: options.value
        });

        if (response.success) {
          logger.success(`✓ Secret rotated: ${name}`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to rotate secret: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error rotating secret: ${err.message}`);
        process.exit(1);
      }
    });
}

function promptSecret(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    // Hide input
    process.stdout.write(prompt);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');

    let value = '';
    process.stdin.on('data', (char) => {
      char = char.toString();

      switch (char) {
        case '\n':
        case '\r':
        case '\u0004':
          process.stdin.setRawMode(false);
          process.stdin.pause();
          rl.close();
          console.log('');
          resolve(value);
          break;
        case '\u0003':
          process.exit(0);
          break;
        case '\u007f':
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
          break;
        default:
          value += char;
          process.stdout.write('*');
          break;
      }
    });
  });
}

