/**
 * Observability Commands
 * Phase 67: Advanced Logging & Observability
 */

import { logger } from '../utils/logger.js';
import chalk from 'chalk';

export function registerObservabilityCommands(program) {
  const obsCmd = program.command('observability').description('Observability management');
  
  obsCmd.command('traces').option('-j, --json', 'JSON output').option('-o, --operation <op>', 'Filter by operation').action(async (options) => {
    try {
      const { getObservabilityManager } = await import('../../observability/ObservabilityManager.js');
      const obs = getObservabilityManager();
      await obs.initialize();
      const filters = options.operation ? { operation: options.operation } : {};
      const traces = await obs.searchTraces(filters);
      if (options.json) {
        console.log(JSON.stringify(traces, null, 2));
      } else {
        console.log(chalk.blue(`\nTraces (${traces.length})\n`));
        for (const trace of traces.slice(0, 10)) {
          console.log(`${trace.id}: ${trace.operation} (${trace.duration}ms)`);
        }
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  obsCmd.command('logs').option('-j, --json', 'JSON output').option('-l, --level <level>', 'Filter by level').action(async (options) => {
    try {
      const { getObservabilityManager } = await import('../../observability/ObservabilityManager.js');
      const obs = getObservabilityManager();
      await obs.initialize();
      const filters = options.level ? { level: options.level } : {};
      const logs = await obs.searchLogs(filters);
      if (options.json) {
        console.log(JSON.stringify(logs, null, 2));
      } else {
        console.log(chalk.blue(`\nLogs (${logs.length})\n`));
        for (const log of logs.slice(0, 20)) {
          const color = log.level === 'error' ? chalk.red : log.level === 'warn' ? chalk.yellow : chalk.blue;
          console.log(color(`[${log.level}] ${log.message}`));
        }
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
}

