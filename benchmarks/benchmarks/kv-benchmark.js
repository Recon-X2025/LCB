/**
 * KV Store Benchmark
 */

import { apiFetch } from '../api-client.js';

export class KVBenchmark {
  constructor(apiBase) {
    this.apiBase = apiBase;
  }

  async run() {
    const results = {};

    // Sequential writes
    results.sequentialWrites = await this.benchmarkSequentialWrites(1000);
    
    // Sequential reads
    results.sequentialReads = await this.benchmarkSequentialReads(1000);
    
    // Concurrent writes
    results.concurrentWrites = await this.benchmarkConcurrentWrites(100, 10);
    
    // Concurrent reads
    results.concurrentReads = await this.benchmarkConcurrentReads(100, 10);
    
    // Mixed workload
    results.mixedWorkload = await this.benchmarkMixedWorkload(500, 10);

    return results;
  }

  async benchmarkSequentialWrites(count) {
    const start = Date.now();
    let errors = 0;

    for (let i = 0; i < count; i++) {
      try {
        await apiFetch(`${this.apiBase}/kv-store/benchmark:seq:${i}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ value: { index: i, data: 'x'.repeat(100) } })
        });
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

  async benchmarkSequentialReads(count) {
    const start = Date.now();
    let errors = 0;

    for (let i = 0; i < count; i++) {
      try {
        await apiFetch(`${this.apiBase}/kv-store/benchmark:seq:${i}`, {
          credentials: 'include'
        });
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

  async benchmarkConcurrentWrites(total, concurrency) {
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
          apiFetch(`${this.apiBase}/kv-store/benchmark:concurrent:${i}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ value: { index: i, data: 'x'.repeat(100) } })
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

  async benchmarkConcurrentReads(total, concurrency) {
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
          apiFetch(`${this.apiBase}/kv-store/benchmark:concurrent:${i}`, {
            credentials: 'include'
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

  async benchmarkMixedWorkload(total, concurrency) {
    const start = Date.now();
    let errors = 0;

    const batches = Math.ceil(total / concurrency);
    
    for (let batch = 0; batch < batches; batch++) {
      const batchStart = batch * concurrency;
      const batchEnd = Math.min(batchStart + concurrency, total);
      
      const promises = [];
      for (let i = batchStart; i < batchEnd; i++) {
        // 50% writes, 50% reads
        if (i % 2 === 0) {
          promises.push(
            apiFetch(`${this.apiBase}/kv-store/benchmark:mixed:${i}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ value: { index: i, data: 'x'.repeat(100) } })
            }).catch(() => errors++)
          );
        } else {
          promises.push(
            apiFetch(`${this.apiBase}/kv-store/benchmark:mixed:${i - 1}`, {
              credentials: 'include'
            }).catch(() => errors++)
          );
        }
      }
      await Promise.all(promises);
    }

    const duration = Date.now() - start;
    
    return {
      operations: total,
      duration,
      throughput: (total / duration) * 1000,
      errors
    };
  }
}

