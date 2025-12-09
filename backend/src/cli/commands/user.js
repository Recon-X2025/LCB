import inquirer from 'inquirer';
import chalk from 'chalk';
import { apiRequest } from '../utils.js';

/**
 * User management operations
 */
export const userCommands = {
  async add(username, options) {
    try {
      let password = options.password;

      // Prompt for password if not provided
      if (!password) {
        const answers = await inquirer.prompt([
          {
            type: 'password',
            name: 'password',
            message: 'Enter password:',
            mask: '*'
          },
          {
            type: 'password',
            name: 'confirmPassword',
            message: 'Confirm password:',
            mask: '*'
          }
        ]);

        if (answers.password !== answers.confirmPassword) {
          console.error(chalk.red('✗ Passwords do not match'));
          process.exit(1);
        }

        password = answers.password;
      }

      const result = await apiRequest('POST', `/api/auth/users`, {
        username,
        password,
        role: options.role || 'readonly',
        tenant: options.tenant || 'default'
      });

      console.log(chalk.green(`✓ User '${username}' created successfully`));
      console.log(chalk.gray(`  Role: ${result.user.role}`));
      console.log(chalk.gray(`  Tenant: ${result.user.tenant}`));
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async list() {
    try {
      const result = await apiRequest('GET', `/api/auth/users`);
      const users = result.users || [];
      
      if (users.length === 0) {
        console.log(chalk.yellow('No users found'));
        return;
      }

      console.log(chalk.blue('Users:'));
      users.forEach(user => {
        console.log(`  • ${user.username} (${user.role}) - ${user.tenant}`);
      });
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async token(username, options) {
    try {
      // For token generation, we need to login first
      // In production, this would use a dedicated token endpoint
      console.log(chalk.blue(`Generating token for user '${username}'...`));
      
      // Prompt for password
      const answers = await inquirer.prompt([
        {
          type: 'password',
          name: 'password',
          message: 'Enter password:',
          mask: '*'
        }
      ]);

      const loginResult = await apiRequest('POST', `/api/auth/login`, {
        username,
        password: answers.password,
        tenant: options.tenant || 'default'
      });

      if (loginResult.token) {
        console.log(chalk.green(`✓ Token generated for '${username}'`));
        console.log(chalk.gray(`  Token: ${loginResult.token}`));
        console.log(chalk.yellow('  ⚠ Save this token securely'));
      } else {
        console.log(chalk.yellow('⚠ Login successful but no token returned'));
      }
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  }
};


