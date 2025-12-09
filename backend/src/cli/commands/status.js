import http from 'http';
import chalk from 'chalk';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';

/**
 * Show running services, ports, and health
 */
export async function statusCommand() {
  console.log(chalk.blue('📊 Local Cloud in a Box Status\n'));

  const configPath = join(process.cwd(), 'config.json');
  let config = {};
  
  if (existsSync(configPath)) {
    try {
      const configContent = await readFile(configPath, 'utf-8');
      config = JSON.parse(configContent);
    } catch (err) {
      // Ignore config errors
    }
  }

  const port = config.server?.port || 3001;
  const host = config.server?.host || '0.0.0.0';

  // Check if server is running
  const serverRunning = await checkServerHealth(`http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);

  if (serverRunning) {
    console.log(chalk.green('✓ Backend server: RUNNING'));
    console.log(chalk.gray(`  Port: ${port}`));
    console.log(chalk.gray(`  Host: ${host}\n`));

    // Try to get services status
    try {
      const servicesStatus = await getServicesStatus(`http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
      console.log(chalk.blue('Services:'));
      servicesStatus.forEach(service => {
        const statusIcon = service.status === 'running' ? chalk.green('✓') : chalk.red('✗');
        console.log(`  ${statusIcon} ${service.name}: ${service.status}`);
      });
    } catch (err) {
      console.log(chalk.yellow('  ⚠ Could not fetch service status'));
    }
  } else {
    console.log(chalk.red('✗ Backend server: NOT RUNNING'));
    console.log(chalk.yellow('\n  Start the server with: lcb start\n'));
  }

  // Show configuration
  console.log(chalk.blue('\nConfiguration:'));
  console.log(chalk.gray(`  Storage Engine: ${config.storage?.engine || 'sqlite'}`));
  console.log(chalk.gray(`  Cluster Mode: ${config.cluster?.enabled ? 'enabled' : 'disabled'}`));
  
  if (config.cluster?.enabled) {
    console.log(chalk.gray(`  Replication Factor: ${config.cluster.replicationFactor || 3}`));
  }
}

async function checkServerHealth(url) {
  return new Promise((resolve) => {
    const req = http.get(`${url}/health`, (res) => {
      resolve(res.statusCode === 200);
    });

    req.on('error', () => {
      resolve(false);
    });

    req.setTimeout(2000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function getServicesStatus(baseUrl) {
  return new Promise((resolve, reject) => {
    const req = http.get(`${baseUrl}/api/services`, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const result = JSON.parse(data);
          resolve(result.services || []);
        } catch {
          reject(new Error('Invalid response'));
        }
      });
    });

    req.on('error', reject);
    req.setTimeout(2000, () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
  });
}

