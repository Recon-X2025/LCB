import { spawn } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';
import http from 'http';

/**
 * Start all core services
 */
export async function startCommand(options) {
  console.log(chalk.blue('🚀 Starting Local Cloud in a Box...\n'));

  const backendPath = join(process.cwd(), 'backend');
  const indexPath = join(backendPath, 'src', 'index.js');

  if (!existsSync(indexPath)) {
    console.error(chalk.red('✗ Backend not found. Run from project root.'));
    process.exit(1);
  }

  // Check if already running
  const isRunning = await checkServerRunning();
  if (isRunning) {
    console.log(chalk.yellow('⚠ Server is already running'));
    return;
  }

  // Start backend server
  const child = spawn('node', [indexPath], {
    cwd: backendPath,
    stdio: options.daemon ? 'ignore' : 'inherit',
    detached: options.daemon
  });

  if (options.daemon) {
    child.unref();
    console.log(chalk.green('✓ Server started in background'));
    console.log(chalk.gray(`  PID: ${child.pid}`));
  } else {
    console.log(chalk.green('✓ Server starting...'));
    console.log(chalk.gray('  Press Ctrl+C to stop\n'));

    // Wait for server to be ready
    await waitForServer();

    child.on('exit', (code) => {
      if (code !== 0 && code !== null) {
        console.error(chalk.red(`\n✗ Server exited with code ${code}`));
      }
    });

    // Handle graceful shutdown
    process.on('SIGINT', () => {
      console.log(chalk.yellow('\n\nShutting down...'));
      child.kill();
      process.exit(0);
    });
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

async function waitForServer(maxAttempts = 30) {
  for (let i = 0; i < maxAttempts; i++) {
    const isRunning = await checkServerRunning();
    if (isRunning) {
      console.log(chalk.green('✓ Server is ready!\n'));
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  console.log(chalk.yellow('⚠ Server may still be starting...'));
}

