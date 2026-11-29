/**
 * Queue Benchmark
 */

import { apiFetch } from '../api-client.js';

export class QueueBenchmark {
  constructor(apiBase) {
    this.apiBase = apiBase;
  }

  async run() {
    const results = {};

    // Sequential enqueue
    results.sequentialEnqueue = await this.benchmarkSequentialEnqueue(1000);
    
    // Sequential dequeue
    results.sequentialDequeue = await this.benchmarkSequentialDequeue(1000);
    
    // Concurrent enqueue (queue flood)
    results.concurrentEnqueue = await this.benchmarkConcurrentEnqueue(500, 20);
    
    // Concurrent dequeue
    results.concurrentDequeue = await this.benchmarkConcurrentDequeue(500, 20);
    
    // Mixed workload
    results.mixedWorkload = await this.benchmarkMixedWorkload(500, 10);

    return results;
  }

  async benchmarkSequentialEnqueue(count) {
    const queueName = `benchmark-seq-${Date.now()}`;
    const start = Date.now();
    let errors = 0;

    for (let i = 0; i < count; i++) {
      try {
        await apiFetch(`${this.apiBase}/queue/${queueName}/enqueue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ message: { index: i, data: 'x'.repeat(100) } })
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

  async benchmarkSequentialDequeue(count) {
    const queueName = `benchmark-seq-${Date.now()}`;
    
    // Pre-fill queue
    for (let i = 0; i < count; i++) {
      await apiFetch(`${this.apiBase}/queue/${queueName}/enqueue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ message: { index: i } })
      });
    }

    const start = Date.now();
    let errors = 0;

    for (let i = 0; i < count; i++) {
      try {
        await apiFetch(`${this.apiBase}/queue/${queueName}/dequeue`, {
          method: 'POST',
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

  async benchmarkConcurrentEnqueue(total, concurrency) {
    const queueName = `benchmark-concurrent-${Date.now()}`;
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
          apiFetch(`${this.apiBase}/queue/${queueName}/enqueue`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ message: { index: i, data: 'x'.repeat(100) } })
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

  async benchmarkConcurrentDequeue(total, concurrency) {
    const queueName = `benchmark-concurrent-deq-${Date.now()}`;
    
    // Pre-fill queue
    for (let i = 0; i < total; i++) {
      await apiFetch(`${this.apiBase}/queue/${queueName}/enqueue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ message: { index: i } })
      });
    }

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
          apiFetch(`${this.apiBase}/queue/${queueName}/dequeue`, {
            method: 'POST',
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
    const queueName = `benchmark-mixed-${Date.now()}`;
    const start = Date.now();
    let errors = 0;

    const batches = Math.ceil(total / concurrency);
    
    for (let batch = 0; batch < batches; batch++) {
      const batchStart = batch * concurrency;
      const batchEnd = Math.min(batchStart + concurrency, total);
      
      const promises = [];
      for (let i = batchStart; i < batchEnd; i++) {
        // 70% enqueue, 30% dequeue
        if (i % 10 < 7) {
          promises.push(
            apiFetch(`${this.apiBase}/queue/${queueName}/enqueue`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ message: { index: i } })
            }).catch(() => errors++)
          );
        } else {
          promises.push(
            apiFetch(`${this.apiBase}/queue/${queueName}/dequeue`, {
              method: 'POST',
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

