import http from 'http';
import chalk from 'chalk';

/**
 * Gracefully shut down all services
 */
export async function stopCommand() {
  console.log(chalk.blue('🛑 Stopping Local Cloud in a Box...\n'));

  // Check if server is running
  const isRunning = await checkServerRunning();
  
  if (!isRunning) {
    console.log(chalk.yellow('⚠ Server is not running'));
    return;
  }

  // Try to call shutdown endpoint (if implemented)
  try {
    await shutdownServer();
    console.log(chalk.green('✓ Server stopped gracefully'));
  } catch (err) {
    console.log(chalk.yellow('⚠ Could not stop server gracefully'));
    console.log(chalk.gray('  You may need to stop it manually (Ctrl+C or kill process)'));
  }
}

async function checkServerRunning() {
  return new Promise((resolve) => {
    const req = http.get('http://localhost:3001/health', (res) => {
      resolve(res.statusCode === 200);
    });

    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function shutdownServer() {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: 'localhost',
      port: 3001,
      path: '/api/shutdown',
      method: 'POST'
    }, (res) => {
      if (res.statusCode === 200) {
        resolve();
      } else {
        reject(new Error(`Status: ${res.statusCode}`));
      }
    });

    req.on('error', reject);
    req.setTimeout(5000, () => {
      req.destroy();
      reject(new Error('Timeout'));
    });

    req.end();
  });
}

