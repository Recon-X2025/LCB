/**
 * Notebook Service
 * Optional local notebook runtime integration (Jupyter-lite)
 * Disabled by default
 */

import { getStorageManager } from '../core/storage/StorageManager.js';
import { EventEmitter } from 'events';

/**
 * Notebook Service
 * Manages optional notebook runtime
 */
export class NotebookService extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.enabled = config.enabled || false;
    this.port = config.port || 8888;
    this.basePath = config.basePath || './data/notebooks';
    this.server = null;
  }
  
  /**
   * Initialize notebook service
   */
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    // Load enabled state from storage
    const savedState = await this.storageManager.get('notebook:enabled');
    if (savedState !== null) {
      this.enabled = savedState;
    }
    
    // Start if enabled
    if (this.enabled) {
      await this.start();
    }
    
    console.log(`✓ Notebook service initialized (enabled: ${this.enabled})`);
  }
  
  /**
   * Check if notebook is enabled
   */
  isEnabled() {
    return this.enabled;
  }
  
  /**
   * Enable notebook service
   */
  async enable() {
    if (this.enabled) {
      return { success: true, message: 'Notebook already enabled' };
    }
    
    this.enabled = true;
    await this.storageManager.put('notebook:enabled', true);
    
    await this.start();
    
    this.emit('enabled');
    
    return {
      success: true,
      message: 'Notebook service enabled',
      url: `http://localhost:${this.port}/notebook`
    };
  }
  
  /**
   * Disable notebook service
   */
  async disable() {
    if (!this.enabled) {
      return { success: true, message: 'Notebook already disabled' };
    }
    
    this.enabled = false;
    await this.storageManager.put('notebook:enabled', false);
    
    await this.stop();
    
    this.emit('disabled');
    
    return {
      success: true,
      message: 'Notebook service disabled'
    };
  }
  
  /**
   * Start notebook server
   */
  async start() {
    if (this.server) {
      return; // Already running
    }
    
    // For Jupyter-lite, we serve static files
    // In a real implementation, this would start a Jupyter-lite server
    // For now, we'll just mark it as started
    
    this.server = {
      port: this.port,
      startedAt: new Date().toISOString()
    };
    
    console.log(`✓ Notebook server started on port ${this.port}`);
    this.emit('started', { port: this.port });
  }
  
  /**
   * Stop notebook server
   */
  async stop() {
    if (!this.server) {
      return; // Not running
    }
    
    // Stop server (in real implementation)
    this.server = null;
    
    console.log('✓ Notebook server stopped');
    this.emit('stopped');
  }
  
  /**
   * Get notebook status
   */
  async getStatus() {
    return {
      enabled: this.enabled,
      running: this.server !== null,
      port: this.port,
      basePath: this.basePath,
      url: this.enabled ? `http://localhost:${this.port}/notebook` : null
    };
  }
  
  /**
   * Get notebook configuration
   */
  async getConfig() {
    return {
      enabled: this.enabled,
      port: this.port,
      basePath: this.basePath
    };
  }
  
  /**
   * Update notebook configuration
   */
  async updateConfig(config) {
    const updates = {};
    
    if (config.port !== undefined) {
      this.port = config.port;
      updates.port = config.port;
    }
    
    if (config.basePath !== undefined) {
      this.basePath = config.basePath;
      updates.basePath = config.basePath;
    }
    
    await this.storageManager.put('notebook:config', {
      port: this.port,
      basePath: this.basePath
    });
    
    // Restart if running
    if (this.enabled && this.server) {
      await this.stop();
      await this.start();
    }
    
    return {
      success: true,
      config: {
        enabled: this.enabled,
        port: this.port,
        basePath: this.basePath
      }
    };
  }
  
  /**
   * List notebooks
   */
  async listNotebooks() {
    if (!this.enabled) {
      throw new Error('Notebook service is disabled');
    }
    
    // In a real implementation, this would list .ipynb files
    // For now, return empty list
    return [];
  }
  
  /**
   * Get notebook content
   */
  async getNotebook(notebookId) {
    if (!this.enabled) {
      throw new Error('Notebook service is disabled');
    }
    
    // In a real implementation, this would load .ipynb file
    throw new Error('Not implemented');
  }
  
  /**
   * Save notebook
   */
  async saveNotebook(notebookId, content) {
    if (!this.enabled) {
      throw new Error('Notebook service is disabled');
    }
    
    // In a real implementation, this would save .ipynb file
    throw new Error('Not implemented');
  }
}

// Singleton instance
let notebookServiceInstance = null;

export function getNotebookService(config = {}) {
  if (!notebookServiceInstance) {
    notebookServiceInstance = new NotebookService(config);
  }
  return notebookServiceInstance;
}

