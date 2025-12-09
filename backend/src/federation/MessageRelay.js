/**
 * Message Relay - Handles async cross-region message delivery
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getFederationManager } from './FederationManager.js';
import fetch from 'node-fetch';

export class MessageRelay extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.federationManager = null;
    this.messageQueue = new Map(); // messageId -> message
    this.deliveryAttempts = new Map(); // messageId -> attempts
    this.maxRetries = 3;
    this.retryDelay = 5000; // 5 seconds
    this.initialized = false;
  }

  /**
   * Initialize message relay
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    this.federationManager = getFederationManager();
    await this.federationManager.initialize();

    // Load pending messages
    await this.loadPendingMessages();

    // Start relay worker
    this.startRelayWorker();

    this.initialized = true;
    console.log('✓ Message relay initialized');
  }

  /**
   * Load pending messages from storage
   */
  async loadPendingMessages() {
    try {
      const messages = await this.storageManager.get('federation:pending-messages') || {};
      for (const [messageId, messageData] of Object.entries(messages)) {
        this.messageQueue.set(messageId, messageData);
        this.deliveryAttempts.set(messageId, messageData.attempts || 0);
      }
    } catch (err) {
      console.warn('Failed to load pending messages:', err.message);
    }
  }

  /**
   * Save pending messages to storage
   */
  async savePendingMessages() {
    const messages = {};
    for (const [messageId, messageData] of this.messageQueue.entries()) {
      messages[messageId] = {
        ...messageData,
        attempts: this.deliveryAttempts.get(messageId) || 0
      };
    }
    await this.storageManager.put('federation:pending-messages', messages);
  }

  /**
   * Send message to remote region
   */
  async sendMessage(targetRegionId, message, options = {}) {
    await this.initialize();

    const region = await this.federationManager.getRegion(targetRegionId);
    if (!region) {
      throw new Error(`Region ${targetRegionId} not found`);
    }

    if (region.status !== 'connected') {
      throw new Error(`Region ${targetRegionId} is not connected`);
    }

    const messageId = `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    const messageData = {
      id: messageId,
      targetRegionId,
      targetUrl: region.url,
      message,
      options: {
        priority: options.priority || 0,
        ttl: options.ttl || 3600000, // 1 hour default
        retry: options.retry !== false
      },
      createdAt: Date.now(),
      status: 'pending',
      attempts: 0
    };

    // Add to queue
    this.messageQueue.set(messageId, messageData);
    this.deliveryAttempts.set(messageId, 0);
    await this.savePendingMessages();

    // Try immediate delivery
    await this.deliverMessage(messageId);

    return {
      success: true,
      messageId,
      status: this.messageQueue.get(messageId).status
    };
  }

  /**
   * Deliver a message
   */
  async deliverMessage(messageId) {
    const messageData = this.messageQueue.get(messageId);
    if (!messageData) {
      return false;
    }

    // Check TTL
    if (messageData.options.ttl && Date.now() > messageData.createdAt + messageData.options.ttl) {
      messageData.status = 'expired';
      this.messageQueue.delete(messageId);
      this.deliveryAttempts.delete(messageId);
      await this.savePendingMessages();
      this.emit('message-expired', { messageId });
      return false;
    }

    // Check max retries
    const attempts = this.deliveryAttempts.get(messageId) || 0;
    if (attempts >= this.maxRetries) {
      messageData.status = 'failed';
      await this.savePendingMessages();
      this.emit('message-failed', { messageId, attempts });
      return false;
    }

    try {
      const response = await fetch(`${messageData.targetUrl}/api/federation/message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          fromRegion: 'local-region',
          message: messageData.message,
          messageId
        }),
        timeout: 10000
      });

      if (response.ok) {
        messageData.status = 'delivered';
        messageData.deliveredAt = Date.now();
        this.messageQueue.delete(messageId);
        this.deliveryAttempts.delete(messageId);
        await this.savePendingMessages();
        this.emit('message-delivered', { messageId });
        return true;
      } else {
        throw new Error(`Delivery failed: ${response.statusText}`);
      }
    } catch (err) {
      // Increment attempts
      const newAttempts = attempts + 1;
      this.deliveryAttempts.set(messageId, newAttempts);
      messageData.status = 'retrying';
      await this.savePendingMessages();

      this.emit('message-retry', { messageId, attempts: newAttempts, error: err.message });

      // Schedule retry if enabled
      if (messageData.options.retry && newAttempts < this.maxRetries) {
        setTimeout(() => {
          this.deliverMessage(messageId);
        }, this.retryDelay * newAttempts); // Exponential backoff
      }

      return false;
    }
  }

  /**
   * Start relay worker (processes pending messages)
   */
  startRelayWorker() {
    // Process queue every 5 seconds
    setInterval(async () => {
      await this.processQueue();
    }, 5000);
  }

  /**
   * Process message queue
   */
  async processQueue() {
    const pendingMessages = Array.from(this.messageQueue.entries())
      .filter(([id, msg]) => msg.status === 'pending' || msg.status === 'retrying')
      .sort((a, b) => {
        // Sort by priority (higher first), then by creation time
        const priorityDiff = (b[1].options.priority || 0) - (a[1].options.priority || 0);
        if (priorityDiff !== 0) return priorityDiff;
        return a[1].createdAt - b[1].createdAt;
      });

    // Process up to 10 messages at a time
    const toProcess = pendingMessages.slice(0, 10);

    for (const [messageId] of toProcess) {
      await this.deliverMessage(messageId);
    }
  }

  /**
   * Get message status
   */
  async getMessageStatus(messageId) {
    await this.initialize();

    const messageData = this.messageQueue.get(messageId);
    if (!messageData) {
      return null;
    }

    return {
      id: messageId,
      status: messageData.status,
      attempts: this.deliveryAttempts.get(messageId) || 0,
      createdAt: messageData.createdAt,
      deliveredAt: messageData.deliveredAt
    };
  }

  /**
   * Get queue statistics
   */
  async getQueueStats() {
    await this.initialize();

    const messages = Array.from(this.messageQueue.values());
    const stats = {
      total: messages.length,
      pending: messages.filter(m => m.status === 'pending').length,
      retrying: messages.filter(m => m.status === 'retrying').length,
      delivered: messages.filter(m => m.status === 'delivered').length,
      failed: messages.filter(m => m.status === 'failed').length,
      expired: messages.filter(m => m.status === 'expired').length
    };

    return stats;
  }

  /**
   * Handle incoming message from remote region
   */
  async handleIncomingMessage(messageData) {
    await this.initialize();

    const { fromRegion, message, messageId } = messageData;

    // Verify region is federated
    const region = await this.federationManager.getRegion(fromRegion);
    if (!region) {
      throw new Error(`Unknown region: ${fromRegion}`);
    }

    // Emit message event
    this.emit('message-received', {
      fromRegion,
      message,
      messageId,
      receivedAt: Date.now()
    });

    return {
      success: true,
      messageId
    };
  }
}

// Singleton instance
let messageRelayInstance = null;

export function getMessageRelay() {
  if (!messageRelayInstance) {
    messageRelayInstance = new MessageRelay();
  }
  return messageRelayInstance;
}

