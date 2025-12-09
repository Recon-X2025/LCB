/**
 * ML Training Pipeline
 * Phase 85: ML Model Training Pipeline
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class TrainingPipeline extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.experiments = new Map();
    this.models = new Map();
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    await this.loadExperiments();
    console.log('✓ ML Training Pipeline initialized');
  }
  
  async loadExperiments() {
    try {
      const keys = await this.storageManager.list('ml-experiment:');
      for (const key of keys) {
        const exp = await this.storageManager.get(key);
        if (exp) this.experiments.set(exp.id, exp);
      }
    } catch (err) {
      console.warn('Failed to load experiments:', err.message);
    }
  }
  
  async createExperiment(spec) {
    const experiment = {
      id: `exp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: spec.name,
      modelType: spec.modelType,
      status: 'pending',
      distributed: spec.distributed || false,
      createdAt: new Date().toISOString(),
      ...spec
    };
    this.experiments.set(experiment.id, experiment);
    await this.storageManager.put(`ml-experiment:${experiment.id}`, experiment);
    this.emit('experiment:created', experiment);
    return experiment;
  }
  
  async trackModel(modelId, version, metadata) {
    const model = {
      id: modelId,
      version,
      metadata,
      trackedAt: new Date().toISOString()
    };
    this.models.set(`${modelId}:${version}`, model);
    await this.storageManager.put(`ml-model:${modelId}:${version}`, model);
    return model;
  }
  
  async listExperiments() {
    return Array.from(this.experiments.values());
  }
}

export function getTrainingPipeline() {
  if (!global.trainingPipelineInstance) {
    global.trainingPipelineInstance = new TrainingPipeline();
  }
  return global.trainingPipelineInstance;
}

