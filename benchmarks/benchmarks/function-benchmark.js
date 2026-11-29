/**
 * Function Benchmark
 */

import { apiFetch } from '../api-client.js';

export class FunctionBenchmark {
  constructor(apiBase) {
    this.apiBase = apiBase;
  }

  async run() {
    const results = {};

    // Register a test function first
    await this.registerTestFunction();

    // Sequential invocations
    results.sequentialInvocations = await this.benchmarkSequentialInvocations(100);
    
    // Concurrent invocations
    results.concurrentInvocations = await this.benchmarkConcurrentInvocations(100, 10);
    
    // Cold start invocations
    results.coldStarts = await this.benchmarkColdStarts(20);

    // Cleanup

    return results;
  }

  async registerTestFunction() {
    const functionCode = `
      export default async function handler(params) {
        // Simple computation
        let sum = 0;
        for (let i = 0; i < 1000; i++) {
          sum += i;
        }
        return { result: sum, params };
      }
    `;

    try {
      await apiFetch(`${this.apiBase}/compute/functions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: 'benchmark-function',
          language: 'javascript',
          code: functionCode
        })
      });
    } catch (err) {
      console.warn('Failed to register function:', err.message);
    }
  }

  async benchmarkSequentialInvocations(count) {
    const start = Date.now();
    let errors = 0;

    for (let i = 0; i < count; i++) {
      try {
        const response = await apiFetch(`${this.apiBase}/compute/functions/benchmark-function/execute`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ params: { index: i } })
        });
        if (!response.ok) errors++;
      } catch (err) {
        errors++;
      }
    }

    const duration = Date.now() - start;
    return {
      operations: count,
      duration,
      throughput: (count / duration) * 1000,
      errors
    };
  }

  async benchmarkConcurrentInvocations(total, concurrency) {
    const start = Date.now();
    const latencies = [];
    let errors = 0;

    const batches = Math.ceil(total / concurrency);
    
    for (let batch = 0; batch < batches; batch++) {
      const batchStart = batch * concurrency;
      const batchEnd = Math.min(batchStart + concurrency, total);
      
      const promises = [];
      for (let i = batchStart; i < batchEnd; i++) {
        const opStart = Date.now();
        promises.push(
          apiFetch(`${this.apiBase}/compute/functions/benchmark-function/execute`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ params: { index: i } })
          })
            .then(() => {
              latencies.push(Date.now() - opStart);
            })
            .catch(() => {
              errors++;
            })
        );
      }
      await Promise.all(promises);
    }

    const duration = Date.now() - start;
    latencies.sort((a, b) => a - b);
    
    return {
      operations: total,
      duration,
      throughput: (total / duration) * 1000,
      avgLatency: latencies.reduce((a, b) => a + b, 0) / latencies.length,
      p95Latency: latencies[Math.floor(latencies.length * 0.95)],
      p99Latency: latencies[Math.floor(latencies.length * 0.99)],
      errors
    };
  }

  async benchmarkColdStarts(count) {
    // Delete and re-register function for each invocation to simulate cold starts
    const latencies = [];
    let errors = 0;

    for (let i = 0; i < count; i++) {
      try {
        // Delete function
        await apiFetch(`${this.apiBase}/compute/functions/benchmark-function`, {
          method: 'DELETE',
          credentials: 'include'
        }).catch(() => {});

        // Re-register
        await this.registerTestFunction();
        await new Promise(resolve => setTimeout(resolve, 100)); // Small delay

        // Invoke
        const opStart = Date.now();
        await apiFetch(`${this.apiBase}/compute/functions/benchmark-function/execute`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ params: { index: i } })
        });
        latencies.push(Date.now() - opStart);
      } catch (err) {
        errors++;
      }
    }

    latencies.sort((a, b) => a - b);
    const duration = latencies.reduce((a, b) => a + b, 0);
    
    return {
      operations: count,
      duration,
      throughput: (count / duration) * 1000,
      avgLatency: duration / latencies.length,
      p95Latency: latencies[Math.floor(latencies.length * 0.95)],
      p99Latency: latencies[Math.floor(latencies.length * 0.99)],
      errors
    };
  }

  async cleanup() {
    try {
      await apiFetch(`${this.apiBase}/function-runner/benchmark-function`, {
        method: 'DELETE',
        credentials: 'include'
      });
    } catch (err) {
      // Ignore cleanup errors
    }
  }
}

