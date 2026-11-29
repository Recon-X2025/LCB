/**
 * Compare benchmark results with baseline
 */

import { appendFile, readFile, readdir, writeFile } from 'fs/promises';
import { join } from 'path';
import chalk from 'chalk';

const RESULTS_DIR = join(process.cwd(), 'results');
const BASELINE_FILE = join(RESULTS_DIR, 'baseline.json');
const REGRESSION_THRESHOLD = 0.10; // 10% performance degradation

async function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `${name}=${value}\\n`);
  }
}

async function findLatestResult() {
  const files = await readdir(RESULTS_DIR);
  const resultFiles = files.filter(f => f.startsWith('benchmark-') && f.endsWith('.json'));
  if (resultFiles.length === 0) {
    throw new Error('No benchmark results found');
  }
  
  // Sort by timestamp (filename contains timestamp)
  resultFiles.sort().reverse();
  return join(RESULTS_DIR, resultFiles[0]);
}

async function compareResults() {
  try {
    // Load baseline
    let baseline;
    try {
      const baselineContent = await readFile(BASELINE_FILE, 'utf-8');
      baseline = JSON.parse(baselineContent);
    } catch (err) {
      console.log(chalk.yellow('⚠ No baseline found, using current results as baseline'));
      const latestResult = await findLatestResult();
      const latestContent = await readFile(latestResult, 'utf-8');
      baseline = JSON.parse(latestContent);
      await writeFile(BASELINE_FILE, latestContent);
      await setOutput('has_regression', 'false');
      await setOutput('regression_details', '[]');
      console.log(chalk.green('✓ Baseline created')); 
      return;
    }

    // Load latest results
    const latestResult = await findLatestResult();
    const latestContent = await readFile(latestResult, 'utf-8');
    const latest = JSON.parse(latestContent);

    // Compare results
    const regressions = [];
    const improvements = [];

    for (const [benchmarkName, benchmarkResults] of Object.entries(latest.benchmarks)) {
      const baselineResults = baseline.benchmarks[benchmarkName];
      if (!baselineResults) continue;

      for (const [testName, testResults] of Object.entries(benchmarkResults)) {
        const baselineTest = baselineResults[testName];
        if (!baselineTest) continue;

        // Compare throughput
        const throughputDiff = (testResults.throughput - baselineTest.throughput) / baselineTest.throughput;
        
        if (throughputDiff < -REGRESSION_THRESHOLD) {
          regressions.push({
            benchmark: benchmarkName,
            test: testName,
            baseline: baselineTest.throughput,
            current: testResults.throughput,
            degradation: (Math.abs(throughputDiff) * 100).toFixed(2) + '%'
          });
        } else if (throughputDiff > REGRESSION_THRESHOLD) {
          improvements.push({
            benchmark: benchmarkName,
            test: testName,
            baseline: baselineTest.throughput,
            current: testResults.throughput,
            improvement: (throughputDiff * 100).toFixed(2) + '%'
          });
        }
      }
    }

    // Output results
    if (regressions.length > 0) {
      console.log(chalk.red('\n❌ Performance Regressions Detected:\n'));
      regressions.forEach(reg => {
        console.log(chalk.red(`  ${reg.benchmark}/${reg.test}:`));
        console.log(`    Baseline: ${reg.baseline.toFixed(2)} ops/sec`);
        console.log(`    Current:  ${reg.current.toFixed(2)} ops/sec`);
        console.log(`    Degradation: ${reg.degradation}\n`);
      });
      
      // Set output for GitHub Actions
      await setOutput('has_regression', 'true');
      await setOutput('regression_details', JSON.stringify(regressions));
    } else {
      console.log(chalk.green('\n✓ No performance regressions detected\n'));
      
      if (improvements.length > 0) {
        console.log(chalk.green('Performance Improvements:\n'));
        improvements.forEach(imp => {
          console.log(chalk.green(`  ${imp.benchmark}/${imp.test}: +${imp.improvement}`));
        });
      }
      
      await setOutput('has_regression', 'false');
      await setOutput('regression_details', '[]');
    }
  } catch (err) {
    console.error(chalk.red('Error comparing results:'), err);
    await setOutput('has_regression', 'true');
    await setOutput('regression_details', JSON.stringify({ error: err.message }));
    process.exitCode = 1;
  }
}

compareResults();

