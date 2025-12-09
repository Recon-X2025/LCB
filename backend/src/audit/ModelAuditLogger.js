/**
 * Model Audit Logger
 * Logs model invocation metadata and usage (no model internals inspection)
 */

import { writeFile, readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { createHash } from 'crypto';

/**
 * Model Audit Logger
 * Logs model invocations with metadata only (no model internals)
 */
export class ModelAuditLogger {
  constructor(config = {}) {
    this.auditPath = config.auditPath || './data/audit/models';
    this.maxLogSize = config.maxLogSize || 100 * 1024 * 1024; // 100 MB
    this.rotationSize = config.rotationSize || 10 * 1024 * 1024; // 10 MB per file
    this.retentionDays = config.retentionDays || 90; // 90 days
  }
  
  /**
   * Initialize audit logger
   */
  async initialize() {
    await mkdir(this.auditPath, { recursive: true });
    console.log('✓ Model audit logger initialized');
  }
  
  /**
   * Log model invocation
   */
  async logInvocation(invocation) {
    const {
      modelId,
      tenant,
      userId,
      inputSize,
      outputSize,
      executionTime,
      backend,
      success,
      error,
      resourceLimits,
      timestamp = new Date().toISOString()
    } = invocation;
    
    // Create audit entry (metadata only, no model internals)
    const auditEntry = {
      id: this.generateAuditId(),
      timestamp,
      modelId,
      tenant: tenant || 'default',
      userId: userId || 'anonymous',
      metadata: {
        inputSize: inputSize || 0,
        outputSize: outputSize || 0,
        executionTime: executionTime || 0,
        backend: backend || 'unknown',
        success: success !== false,
        error: error || null,
        resourceLimits: resourceLimits || {}
      },
      // Hash input/output for integrity (not storing actual data)
      inputHash: invocation.inputHash || this.hashData(invocation.input),
      outputHash: invocation.outputHash || this.hashData(invocation.output)
    };
    
    // Write to audit log file
    await this.writeAuditEntry(auditEntry);
    
    return auditEntry;
  }
  
  /**
   * Write audit entry to log file
   */
  async writeAuditEntry(entry) {
    const date = new Date(entry.timestamp);
    const dateStr = date.toISOString().split('T')[0]; // YYYY-MM-DD
    const logFile = join(this.auditPath, `model-audit-${dateStr}.jsonl`);
    
    // Check if rotation is needed
    if (existsSync(logFile)) {
      const stats = await import('fs/promises').then(m => m.stat(logFile));
      if (stats.size > this.rotationSize) {
        // Rotate log file
        const rotatedFile = `${logFile}.${Date.now()}`;
        await import('fs/promises').then(m => m.rename(logFile, rotatedFile));
      }
    }
    
    // Append entry as JSONL
    const line = JSON.stringify(entry) + '\n';
    await writeFile(logFile, line, { flag: 'a' });
  }
  
  /**
   * Search audit logs
   */
  async searchLogs(query = {}) {
    const {
      modelId,
      tenant,
      userId,
      startDate,
      endDate,
      success,
      limit = 100,
      offset = 0
    } = query;
    
    const results = [];
    const files = await this.getAuditFiles(startDate, endDate);
    
    // Read and filter entries
    for (const file of files) {
      try {
        const content = await readFile(file, 'utf-8');
        const lines = content.trim().split('\n').filter(l => l);
        
        for (const line of lines) {
          try {
            const entry = JSON.parse(line);
            
            // Apply filters
            if (modelId && entry.modelId !== modelId) continue;
            if (tenant && entry.tenant !== tenant) continue;
            if (userId && entry.userId !== userId) continue;
            if (success !== undefined && entry.metadata.success !== success) continue;
            
            results.push(entry);
          } catch (err) {
            // Skip invalid lines
            console.warn(`Invalid audit entry in ${file}:`, err.message);
          }
        }
      } catch (err) {
        console.warn(`Failed to read audit file ${file}:`, err.message);
      }
    }
    
    // Sort by timestamp (newest first)
    results.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    // Apply pagination
    const paginated = results.slice(offset, offset + limit);
    
    return {
      entries: paginated,
      total: results.length,
      limit,
      offset
    };
  }
  
  /**
   * Get audit files for date range
   */
  async getAuditFiles(startDate, endDate) {
    const files = [];
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();
    
    // Get all audit files
    const { readdir } = await import('fs/promises');
    const entries = await readdir(this.auditPath);
    
    for (const entry of entries) {
      if (!entry.startsWith('model-audit-') || !entry.endsWith('.jsonl')) continue;
      
      // Extract date from filename
      const dateMatch = entry.match(/model-audit-(\d{4}-\d{2}-\d{2})/);
      if (!dateMatch) continue;
      
      const fileDate = new Date(dateMatch[1]);
      if (fileDate >= start && fileDate <= end) {
        files.push(join(this.auditPath, entry));
      }
    }
    
    // Sort by date (newest first)
    files.sort().reverse();
    
    return files;
  }
  
  /**
   * Get audit statistics
   */
  async getStatistics(query = {}) {
    const {
      modelId,
      tenant,
      startDate,
      endDate
    } = query;
    
    const searchResults = await this.searchLogs({
      modelId,
      tenant,
      startDate,
      endDate,
      limit: 10000 // Get all for statistics
    });
    
    const entries = searchResults.entries;
    
    // Calculate statistics
    const stats = {
      totalInvocations: entries.length,
      successfulInvocations: entries.filter(e => e.metadata.success).length,
      failedInvocations: entries.filter(e => !e.metadata.success).length,
      uniqueModels: new Set(entries.map(e => e.modelId)).size,
      uniqueUsers: new Set(entries.map(e => e.userId)).size,
      totalExecutionTime: entries.reduce((sum, e) => sum + (e.metadata.executionTime || 0), 0),
      averageExecutionTime: 0,
      totalInputSize: entries.reduce((sum, e) => sum + (e.metadata.inputSize || 0), 0),
      totalOutputSize: entries.reduce((sum, e) => sum + (e.metadata.outputSize || 0), 0),
      byBackend: {},
      byModel: {},
      byDay: {}
    };
    
    // Calculate average execution time
    if (entries.length > 0) {
      stats.averageExecutionTime = stats.totalExecutionTime / entries.length;
    }
    
    // Group by backend
    for (const entry of entries) {
      const backend = entry.metadata.backend || 'unknown';
      stats.byBackend[backend] = (stats.byBackend[backend] || 0) + 1;
    }
    
    // Group by model
    for (const entry of entries) {
      const model = entry.modelId;
      if (!stats.byModel[model]) {
        stats.byModel[model] = {
          count: 0,
          successful: 0,
          failed: 0,
          totalExecutionTime: 0
        };
      }
      stats.byModel[model].count++;
      if (entry.metadata.success) {
        stats.byModel[model].successful++;
      } else {
        stats.byModel[model].failed++;
      }
      stats.byModel[model].totalExecutionTime += entry.metadata.executionTime || 0;
    }
    
    // Group by day
    for (const entry of entries) {
      const date = new Date(entry.timestamp).toISOString().split('T')[0];
      if (!stats.byDay[date]) {
        stats.byDay[date] = 0;
      }
      stats.byDay[date]++;
    }
    
    return stats;
  }
  
  /**
   * Clean up old audit logs
   */
  async cleanupOldLogs() {
    const cutoffDate = new Date(Date.now() - this.retentionDays * 24 * 60 * 60 * 1000);
    const { readdir, unlink } = await import('fs/promises');
    
    const entries = await readdir(this.auditPath);
    let deleted = 0;
    
    for (const entry of entries) {
      if (!entry.startsWith('model-audit-') || !entry.endsWith('.jsonl')) continue;
      
      const dateMatch = entry.match(/model-audit-(\d{4}-\d{2}-\d{2})/);
      if (!dateMatch) continue;
      
      const fileDate = new Date(dateMatch[1]);
      if (fileDate < cutoffDate) {
        try {
          await unlink(join(this.auditPath, entry));
          deleted++;
        } catch (err) {
          console.warn(`Failed to delete old audit log ${entry}:`, err.message);
        }
      }
    }
    
    return deleted;
  }
  
  /**
   * Generate audit ID
   */
  generateAuditId() {
    const hash = createHash('sha256');
    hash.update(`${Date.now()}-${Math.random()}`);
    return hash.digest('hex').substring(0, 16);
  }
  
  /**
   * Hash data for integrity (not storing actual data)
   */
  hashData(data) {
    if (!data) return null;
    const hash = createHash('sha256');
    hash.update(JSON.stringify(data));
    return hash.digest('hex');
  }
}

// Singleton instance
let loggerInstance = null;

export function getModelAuditLogger(config = {}) {
  if (!loggerInstance) {
    loggerInstance = new ModelAuditLogger(config);
  }
  return loggerInstance;
}

