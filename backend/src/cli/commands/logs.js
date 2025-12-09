import chalk from 'chalk';
import { apiRequest } from '../utils.js';

/**
 * Tail logs from all services
 */
export async function logsCommand(options) {
  const lines = parseInt(options.lines || 100);
  const service = options.service;
  const follow = options.follow;

  console.log(chalk.blue('📋 Logs\n'));

  try {
    const result = await apiRequest('GET', `/api/logs?limit=${lines}${service ? `&serviceId=${service}` : ''}`);
    displayLogs(result.logs || []);

    if (follow) {
      console.log(chalk.yellow('\n⚠ Follow mode not yet implemented'));
      console.log(chalk.gray('  Use -n to specify number of lines'));
    }
  } catch (err) {
    console.error(chalk.red(`✗ Error: ${err.message}`));
    process.exit(1);
  }
}

function displayLogs(logs) {
  if (logs.length === 0) {
    console.log(chalk.yellow('No logs found'));
    return;
  }

  logs.forEach(log => {
    const timestamp = new Date(log.timestamp).toLocaleString();
    const service = log.functionName || log.serviceId || 'system';
    
    if (log.error) {
      console.log(chalk.red(`[${timestamp}] [${service}] ERROR: ${log.error.message}`));
    } else {
      const level = log.type === 'error' ? chalk.red : 
                   log.type === 'warn' ? chalk.yellow : 
                   chalk.gray;
      console.log(level(`[${timestamp}] [${service}] ${log.message || JSON.stringify(log)}`));
    }
  });
}


