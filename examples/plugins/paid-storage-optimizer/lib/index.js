/**
 * Storage Optimizer Pro Plugin
 * Main entry point
 */

import compression from 'compression';

export class StorageOptimizer {
  constructor(context) {
    this.storage = context.storage;
    this.kv = context.kv;
    this.secrets = context.secrets;
    this.logger = context.logger;
    this.compressionKey = null;
  }

  async initialize() {
    this.logger.info('Storage Optimizer Pro initialized');
    
    // Get compression key from secrets
    try {
      this.compressionKey = await this.secrets.get('compression-key');
    } catch (err) {
      this.logger.warn('Compression key not found, using default');
    }
    
    // Initialize configuration
    await this.kv.put('optimizer-config', 'settings', {
      enabled: true,
      compressionLevel: 6,
      autoOptimize: true
    });
  }

  async optimize(bucket, key) {
    this.logger.info(`Optimizing: ${bucket}/${key}`);
    
    // Get original file
    const original = await this.storage.get(bucket, key);
    
    // Compress
    const compressed = await this.compress(original);
    
    // Calculate savings
    const savings = original.length - compressed.length;
    const savingsPercent = (savings / original.length) * 100;
    
    // Store optimized version
    await this.storage.put(bucket, `${key}.optimized`, compressed);
    
    // Update statistics
    await this.updateStats(savings);
    
    return {
      originalSize: original.length,
      compressedSize: compressed.length,
      savings: savings,
      savingsPercent: savingsPercent.toFixed(2)
    };
  }

  async compress(data) {
    // Use compression library
    return compression.gzipSync(data);
  }

  async updateStats(savings) {
    const stats = await this.kv.get('optimizer-config', 'stats') || {
      totalOptimized: 0,
      totalSavings: 0
    };
    
    stats.totalOptimized += 1;
    stats.totalSavings += savings;
    
    await this.kv.put('optimizer-config', 'stats', stats);
  }

  async getStats() {
    return await this.kv.get('optimizer-config', 'stats') || {
      totalOptimized: 0,
      totalSavings: 0
    };
  }
}

export default StorageOptimizer;

