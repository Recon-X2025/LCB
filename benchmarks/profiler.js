/**
 * Performance Profiler
 * Generates flamegraphs and identifies slow paths
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import { writeFile, readFile } from 'fs/promises';
import { join } from 'path';
import chalk from 'chalk';

const execAsync = promisify(exec);

export class Profiler {
  constructor() {
    this.profileData = null;
    this.slowPaths = [];
  }

  /**
   * Run profiler with benchmark
   */
  async profile(benchmarkScript = 'index.js') {
    console.log(chalk.blue('🔍 Starting performance profiling...\n'));

    // Run with --prof flag
    console.log(chalk.yellow('Running benchmark with profiling enabled...'));
    try {
      await execAsync(`node --prof ${benchmarkScript}`);
    } catch (err) {
      console.error(chalk.red('Benchmark failed:'), err.message);
      return;
    }

    // Process profile log
    await this.processProfileLog();
    
    // Generate flamegraph
    await this.generateFlamegraph();
    
    // Identify slow paths
    await this.identifySlowPaths();
    
    // Generate report
    await this.generateReport();
  }

  /**
   * Process Node.js profile log
   */
  async processProfileLog() {
    console.log(chalk.yellow('Processing profile log...'));
    
    try {
      const { stdout } = await execAsync('node --prof-process isolate-*.log');
      this.profileData = stdout;
      
      // Save processed profile
      await writeFile('profile-processed.txt', stdout);
      console.log(chalk.green('✓ Profile processed'));
    } catch (err) {
      console.warn(chalk.yellow('⚠ Could not process profile log (flamegraph.pl may be needed)'));
    }
  }

  /**
   * Generate flamegraph
   */
  async generateFlamegraph() {
    console.log(chalk.yellow('Generating flamegraph...'));
    
    try {
      // Try to use flamegraph.pl if available
      await execAsync('which flamegraph.pl').catch(() => {
        throw new Error('flamegraph.pl not found');
      });
      
      await execAsync('node --prof-process isolate-*.log | flamegraph.pl > flamegraph.svg');
      console.log(chalk.green('✓ Flamegraph generated: flamegraph.svg'));
    } catch (err) {
      console.warn(chalk.yellow('⚠ Flamegraph generation skipped (install flamegraph.pl for SVG output)'));
      console.log(chalk.blue('  Install: https://github.com/brendangregg/FlameGraph'));
    }
  }

  /**
   * Identify slow paths from profile data
   */
  async identifySlowPaths() {
    if (!this.profileData) {
      try {
        this.profileData = await readFile('profile-processed.txt', 'utf-8');
      } catch (err) {
        console.warn(chalk.yellow('⚠ Could not read profile data'));
        return;
      }
    }

    // Parse profile data to find slow functions
    const lines = this.profileData.split('\n');
    const functions = [];

    for (const line of lines) {
      // Look for function entries (format varies by Node.js version)
      if (line.includes('LazyCompile') || line.includes('Function:') || line.includes('Builtin:')) {
        const match = line.match(/(\d+\.\d+)%\s+(.+)/);
        if (match) {
          const percentage = parseFloat(match[1]);
          const functionName = match[2].trim();
          functions.push({ percentage, name: functionName });
        }
      }
    }

    // Sort by percentage and take top 5
    functions.sort((a, b) => b.percentage - a.percentage);
    this.slowPaths = functions.slice(0, 5);

    console.log(chalk.green('\n✓ Top 5 Slow Paths Identified:'));
    this.slowPaths.forEach((path, index) => {
      console.log(chalk.yellow(`  ${index + 1}. ${path.name}: ${path.percentage.toFixed(2)}%`));
    });
  }

  /**
   * Generate performance report
   */
  async generateReport() {
    const report = {
      timestamp: new Date().toISOString(),
      slowPaths: this.slowPaths,
      recommendations: this.generateRecommendations()
    };

    await writeFile('performance-report.json', JSON.stringify(report, null, 2));
    console.log(chalk.green('\n✓ Performance report generated: performance-report.json'));
  }

  /**
   * Generate recommendations based on slow paths
   */
  generateRecommendations() {
    const recommendations = [];

    // Check for common performance issues
    const slowPathNames = this.slowPaths.map(p => p.name.toLowerCase()).join(' ');

    if (slowPathNames.includes('fs') || slowPathNames.includes('readfile') || slowPathNames.includes('writefile')) {
      recommendations.push({
        issue: 'File system operations detected in hot paths',
        recommendation: 'Use async fs patterns and consider batching file operations',
        priority: 'high'
      });
    }

    if (slowPathNames.includes('json.parse') || slowPathNames.includes('json.stringify')) {
      recommendations.push({
        issue: 'JSON serialization in hot paths',
        recommendation: 'Consider caching parsed JSON or using faster serialization libraries',
        priority: 'medium'
      });
    }

    if (slowPathNames.includes('crypto') || slowPathNames.includes('hash')) {
      recommendations.push({
        issue: 'Cryptographic operations in hot paths',
        recommendation: 'Consider offloading crypto operations to worker threads',
        priority: 'high'
      });
    }

    if (slowPathNames.includes('sql') || slowPathNames.includes('query')) {
      recommendations.push({
        issue: 'Database queries in hot paths',
        recommendation: 'Implement connection pooling and query batching',
        priority: 'high'
      });
    }

    if (slowPathNames.includes('vm') || slowPathNames.includes('eval')) {
      recommendations.push({
        issue: 'VM/eval operations detected',
        recommendation: 'Consider pre-compiling or caching compiled code',
        priority: 'medium'
      });
    }

    return recommendations;
  }
}

// Run profiler if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const profiler = new Profiler();
  profiler.profile().catch(err => {
    console.error(chalk.red('Profiling failed:'), err);
    process.exit(1);
  });
}

