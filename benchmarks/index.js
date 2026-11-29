/**
 * Benchmark Runner - Main entry point
 */

import { KVBenchmark } from './benchmarks/kv-benchmark.js';
import { QueueBenchmark } from './benchmarks/queue-benchmark.js';
import { FunctionBenchmark } from './benchmarks/function-benchmark.js';
import { SnapshotBenchmark } from './benchmarks/snapshot-benchmark.js';
import chalk from 'chalk';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';

const API_BASE = process.env.API_BASE || 'http://localhost:3001/api';
const API_KEY = process.env.API_KEY || null;

class BenchmarkRunner {
  constructor() {
    this.results = {
      timestamp: new Date().toISOString(),
      benchmarks: {}
    };
  }

  async authenticate() {
    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          username: process.env.USERNAME || 'admin',
          password: process.env.PASSWORD || 'admin'
        })
      });
      if (response.ok) {
        const setCookie = response.headers.get('set-cookie');
        if (!setCookie) {
          throw new Error('Login succeeded but no session cookie was returned');
        }
        process.env.BENCHMARK_SESSION_COOKIE = setCookie.split(';', 1)[0];
        console.log(chalk.green('✓ Authenticated'));
        return true;
      }
    } catch (err) {
      console.warn(chalk.yellow('⚠ Authentication failed, continuing without auth'));
    }
    return false;
  }

  async runAll() {
    console.log(chalk.blue('\n🚀 Starting Performance Benchmarks\n'));

    await this.authenticate();

    // KV Benchmark
    console.log(chalk.cyan('\n📊 Running KV Store Benchmarks...'));
    const kvBenchmark = new KVBenchmark(API_BASE);
    this.results.benchmarks.kv = await kvBenchmark.run();
    this.printResults('KV Store', this.results.benchmarks.kv);

    // Queue Benchmark
    console.log(chalk.cyan('\n📊 Running Queue Benchmarks...'));
    const queueBenchmark = new QueueBenchmark(API_BASE);
    this.results.benchmarks.queue = await queueBenchmark.run();
    this.printResults('Queue', this.results.benchmarks.queue);

    // Function Benchmark
    console.log(chalk.cyan('\n📊 Running Function Benchmarks...'));
    const functionBenchmark = new FunctionBenchmark(API_BASE);
    this.results.benchmarks.functions = await functionBenchmark.run();
    this.printResults('Functions', this.results.benchmarks.functions);

    // Snapshot Benchmark
    console.log(chalk.cyan('\n📊 Running Snapshot Benchmarks...'));
    const snapshotBenchmark = new SnapshotBenchmark(API_BASE);
    this.results.benchmarks.snapshots = await snapshotBenchmark.run();
    this.printResults('Snapshots', this.results.benchmarks.snapshots);

    // Save results
    await this.saveResults();

    // Print summary
    this.printSummary();
  }

  printResults(name, results) {
    console.log(chalk.green(`\n✓ ${name} Benchmark Complete:`));
    for (const [test, metrics] of Object.entries(results)) {
      console.log(chalk.yellow(`  ${test}:`));
      console.log(`    Operations: ${metrics.operations}`);
      console.log(`    Duration: ${metrics.duration}ms`);
      console.log(`    Throughput: ${metrics.throughput.toFixed(2)} ops/sec`);
      if (metrics.avgLatency) {
        console.log(`    Avg Latency: ${metrics.avgLatency.toFixed(2)}ms`);
      }
      if (metrics.p95Latency) {
        console.log(`    P95 Latency: ${metrics.p95Latency.toFixed(2)}ms`);
      }
      if (metrics.p99Latency) {
        console.log(`    P99 Latency: ${metrics.p99Latency.toFixed(2)}ms`);
      }
      if (metrics.errors) {
        console.log(chalk.red(`    Errors: ${metrics.errors}`));
      }
    }
  }

  printSummary() {
    console.log(chalk.blue('\n📈 Performance Summary\n'));
    
    const allThroughput = [];
    for (const benchmark of Object.values(this.results.benchmarks)) {
      for (const metrics of Object.values(benchmark)) {
        allThroughput.push(metrics.throughput);
      }
    }

    const avgThroughput = allThroughput.reduce((a, b) => a + b, 0) / allThroughput.length;
    const maxThroughput = Math.max(...allThroughput);

    console.log(`Average Throughput: ${avgThroughput.toFixed(2)} ops/sec`);
    console.log(`Peak Throughput: ${maxThroughput.toFixed(2)} ops/sec`);
  }

  async saveResults() {
    const resultsPath = join(process.cwd(), 'results', `benchmark-${Date.now()}.json`);
    await mkdir(join(process.cwd(), 'results'), { recursive: true });
    await writeFile(resultsPath, JSON.stringify(this.results, null, 2));
    console.log(chalk.green(`\n✓ Results saved to ${resultsPath}`));
  }
}

// Run benchmarks
const runner = new BenchmarkRunner();
const args = process.argv.slice(2);

if (args.includes('--all') || args.length === 0) {
  runner.runAll().catch(err => {
    console.error(chalk.red('Benchmark failed:'), err);
    process.exit(1);
  });
} else {
  console.log(chalk.yellow('Use --all to run all benchmarks'));
}

