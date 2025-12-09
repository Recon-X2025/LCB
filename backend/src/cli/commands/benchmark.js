/**
 * Benchmark Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { join } from 'path';
import { logger } from '../utils/logger.js';

export function registerBenchmarkCommands(program) {
  program
    .command('bench run')
    .alias('benchmark')
    .description('Run performance benchmarks')
    .requiredOption('-s, --scenario <scenario>', 'Benchmark scenario: kv, queue, fn, or all')
    .option('-c, --concurrency <n>', 'Concurrency level', '10')
    .option('-d, --duration <seconds>', 'Duration in seconds', '30')
    .option('-o, --out <file>', 'Output file for results')
    .action(async (options) => {
      try {
        logger.info(`Running benchmark: ${options.scenario}...`);
        logger.info(`  Concurrency: ${options.concurrency}`);
        logger.info(`  Duration: ${options.duration}s`);

        // Import and run benchmarks
        const { KVBenchmark } = await import('../../../benchmarks/benchmarks/kv-benchmark.js');
        const { QueueBenchmark } = await import('../../../benchmarks/benchmarks/queue-benchmark.js');
        const { FunctionBenchmark } = await import('../../../benchmarks/benchmarks/function-benchmark.js');

        const API_BASE = process.env.API_BASE || 'http://localhost:3001/api';
        const results = {};

        if (options.scenario === 'kv' || options.scenario === 'all') {
          logger.info('Running KV benchmarks...');
          const kvBenchmark = new KVBenchmark(API_BASE);
          results.kv = await kvBenchmark.run();
        }

        if (options.scenario === 'queue' || options.scenario === 'all') {
          logger.info('Running Queue benchmarks...');
          const queueBenchmark = new QueueBenchmark(API_BASE);
          results.queue = await queueBenchmark.run();
        }

        if (options.scenario === 'fn' || options.scenario === 'all') {
          logger.info('Running Function benchmarks...');
          const functionBenchmark = new FunctionBenchmark(API_BASE);
          results.functions = await functionBenchmark.run();
        }

        // Output results
        if (options.out) {
          const { writeFile } = await import('fs/promises');
          await writeFile(options.out, JSON.stringify(results, null, 2), 'utf-8');
          logger.success(`✓ Results saved to: ${options.out}`);
        } else {
          console.log(chalk.blue('\n📊 Benchmark Results\n'));
          console.log(JSON.stringify(results, null, 2));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error running benchmark: ${err.message}`);
        process.exit(1);
      }
    });
}

