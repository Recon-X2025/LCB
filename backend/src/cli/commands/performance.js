/**
 * Performance Commands
 * Phase 63: Performance Monitoring & Optimization
 */

import { logger } from '../utils/logger.js';
import chalk from 'chalk';

export function registerPerformanceCommands(program) {
  const perfCmd = program.command('performance').description('Performance monitoring');
  
  perfCmd.command('report').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getPerformanceMonitor } = await import('../../monitoring/PerformanceMonitor.js');
      const monitor = getPerformanceMonitor();
      await monitor.initialize();
      const report = await monitor.getPerformanceReport();
      if (options.json) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        console.log(chalk.blue('\nPerformance Report\n'));
        console.log(chalk.bold('API Latency (p95):'), `${report.summary.apiLatencyP95}ms`);
        console.log(chalk.bold('Storage Latency (p95):'), `${report.summary.storageLatencyP95}ms`);
        console.log(chalk.bold('Error Rate:'), `${(report.summary.errorRate * 100).toFixed(2)}%`);
        console.log(chalk.bold('Throughput:'), `${report.summary.throughput.toFixed(2)} req/s`);
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  perfCmd.command('bottlenecks').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getPerformanceMonitor } = await import('../../monitoring/PerformanceMonitor.js');
      const monitor = getPerformanceMonitor();
      await monitor.initialize();
      const analysis = await monitor.analyzePerformance();
      if (options.json) {
        console.log(JSON.stringify(analysis.bottlenecks, null, 2));
      } else {
        console.log(chalk.blue('\nBottlenecks\n'));
        for (const bottleneck of analysis.bottlenecks) {
          const color = bottleneck.severity === 'high' ? chalk.red : chalk.yellow;
          console.log(color(`${bottleneck.type}: ${bottleneck.message}`));
        }
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
}

