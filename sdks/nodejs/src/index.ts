/**
 * Local Cloud in a Box - Node.js SDK
 */

import { StorageClient } from './storage.js';
import { QueueClient } from './queue.js';
import { EventBusClient } from './event-bus.js';
import { AuthClient } from './auth.js';
import { FunctionClient } from './function.js';

export interface SDKConfig {
  baseUrl?: string;
  apiKey?: string;
  tenant?: string;
}

/**
 * Main SDK Client
 */
export class LocalCloudSDK {
  public storage: StorageClient;
  public queue: QueueClient;
  public eventBus: EventBusClient;
  public auth: AuthClient;
  public functions: FunctionClient;

  constructor(config: SDKConfig = {}) {
    const baseUrl = config.baseUrl || 'http://localhost:3001/api';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };

    if (config.apiKey) {
      headers['Authorization'] = `Bearer ${config.apiKey}`;
    }

    this.storage = new StorageClient(baseUrl, headers, config.tenant);
    this.queue = new QueueClient(baseUrl, headers, config.tenant);
    this.eventBus = new EventBusClient(baseUrl, headers, config.tenant);
    this.auth = new AuthClient(baseUrl, headers);
    this.functions = new FunctionClient(baseUrl, headers, config.tenant);
  }
}

export { StorageClient } from './storage.js';
export { QueueClient } from './queue.js';
export { EventBusClient } from './event-bus.js';
export { AuthClient } from './auth.js';
export { FunctionClient } from './function.js';

