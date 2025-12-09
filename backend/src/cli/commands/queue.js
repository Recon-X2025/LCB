import { readFile, existsSync } from 'fs/promises';
import chalk from 'chalk';
import { apiRequest } from '../utils.js';

/**
 * Queue operations
 */
export const queueCommands = {
  async create(queueName) {
    try {
      console.log(chalk.blue(`Creating queue '${queueName}'...`));
      const result = await apiRequest('POST', `/api/queue/${queueName}`);
      console.log(chalk.green(`✓ Queue '${queueName}' created successfully`));
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async send(queueName, payload, options) {
    try {
      let message = payload;

      // If payload is a file path
      if (options.file && existsSync(payload)) {
        const content = await readFile(payload, 'utf-8');
        try {
          message = JSON.parse(content);
        } catch {
          message = content;
        }
      } else {
        // Try to parse as JSON
        try {
          message = JSON.parse(payload);
        } catch {
          // Use as string
          message = payload;
        }
      }

      const result = await apiRequest('POST', `/api/queue/${queueName}/send`, {
        message
      });

      console.log(chalk.green(`✓ Message sent to queue '${queueName}'`));
      console.log(chalk.gray(`  Message ID: ${result.id || 'N/A'}`));
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async receive(queueName, options) {
    try {
      const result = await apiRequest('POST', `/api/queue/${queueName}/receive`, {
        wait: options.wait || false
      });
      
      if (!result || !result.message) {
        if (options.wait) {
          console.log(chalk.yellow('Queue is empty, waiting for message...'));
          // In production, would implement polling
        } else {
          console.log(chalk.yellow('Queue is empty'));
        }
        return;
      }

      console.log(chalk.green(`✓ Message received from queue '${queueName}':`));
      console.log(JSON.stringify(result.message, null, 2));
    } catch (err) {
      if (err.message.includes('404') || err.message.includes('empty')) {
        console.log(chalk.yellow('Queue is empty'));
      } else {
        console.error(chalk.red(`✗ Error: ${err.message}`));
        process.exit(1);
      }
    }
  }
};

