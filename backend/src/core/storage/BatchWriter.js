/**
 * Batch Writer - Batches write operations for better performance
 */

export class BatchWriter {
  constructor(storageEngine, batchSize = 100, flushInterval = 1000) {
    this.storageEngine = storageEngine;
    this.batchSize = batchSize;
    this.flushInterval = flushInterval;
    this.batch = [];
    this.flushTimer = null;
    this.flushPromise = Promise.resolve();
  }

  /**
   * Add operation to batch
   */
  async add(operation) {
    return new Promise((resolve, reject) => {
      this.batch.push({ operation, resolve, reject });

      // Flush if batch is full
      if (this.batch.length >= this.batchSize) {
        this.flush();
      } else if (!this.flushTimer) {
        // Schedule flush after interval
        this.flushTimer = setTimeout(() => {
          this.flush();
        }, this.flushInterval);
      }
    });
  }

  /**
   * Flush batch to storage
   */
  async flush() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    if (this.batch.length === 0) {
      return;
    }

    const currentBatch = this.batch;
    this.batch = [];

    // Wait for previous flush to complete
    await this.flushPromise;

    // Execute batch
    this.flushPromise = this.executeBatch(currentBatch);
    await this.flushPromise;
  }

  /**
   * Execute batch operations
   */
  async executeBatch(batch) {
    try {
      // Group by operation type
      const puts = batch.filter(op => op.operation.type === 'put');
      const deletes = batch.filter(op => op.operation.type === 'delete');

      // Execute puts
      if (puts.length > 0 && this.storageEngine.batchPut) {
        await this.storageEngine.batchPut(puts.map(op => ({
          key: op.operation.key,
          value: op.operation.value
        })));
        puts.forEach(op => op.resolve());
      } else {
        // Fallback to individual operations
        await Promise.all(puts.map(async (op) => {
          try {
            await this.storageEngine.put(op.operation.key, op.operation.value);
            op.resolve();
          } catch (err) {
            op.reject(err);
          }
        }));
      }

      // Execute deletes
      if (deletes.length > 0 && this.storageEngine.batchDelete) {
        await this.storageEngine.batchDelete(deletes.map(op => op.operation.key));
        deletes.forEach(op => op.resolve());
      } else {
        // Fallback to individual operations
        await Promise.all(deletes.map(async (op) => {
          try {
            await this.storageEngine.delete(op.operation.key);
            op.resolve();
          } catch (err) {
            op.reject(err);
          }
        }));
      }
    } catch (err) {
      // Reject all operations on error
      batch.forEach(op => op.reject(err));
    }
  }

  /**
   * Force flush and wait for completion
   */
  async forceFlush() {
    await this.flush();
    await this.flushPromise;
  }
}

