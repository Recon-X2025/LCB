/**
 * Beta Program
 * Phase 68: Beta Program Launch
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

/**
 * Beta Program
 * Beta user onboarding, feedback collection, support system
 */
export class BetaProgram extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.betaUsers = new Map(); // userId -> beta user
    this.feedback = [];
    this.supportTickets = new Map(); // ticketId -> ticket
  }
  
  async initialize() {
    this.storageManager = getStorageManager();
    await this.storageManager.initialize();
    
    // Load beta users and feedback
    await this.loadBetaUsers();
    await this.loadFeedback();
    
    console.log('✓ Beta Program initialized');
  }
  
  /**
   * Load beta users
   */
  async loadBetaUsers() {
    try {
      const userKeys = await this.storageManager.list('beta-user:');
      for (const key of userKeys) {
        const user = await this.storageManager.get(key);
        if (user) {
          this.betaUsers.set(user.userId, user);
        }
      }
    } catch (err) {
      console.warn('Failed to load beta users:', err.message);
    }
  }
  
  /**
   * Load feedback
   */
  async loadFeedback() {
    try {
      const feedbackKeys = await this.storageManager.list('beta-feedback:');
      for (const key of feedbackKeys) {
        const feedback = await this.storageManager.get(key);
        if (feedback) {
          this.feedback.push(feedback);
        }
      }
    } catch (err) {
      console.warn('Failed to load feedback:', err.message);
    }
  }
  
  /**
   * Register beta user
   */
  async registerBetaUser(userSpec) {
    const {
      userId,
      email,
      name,
      company = '',
      useCase = '',
      invitedBy = null
    } = userSpec;
    
    const betaUser = {
      userId,
      email,
      name,
      company,
      useCase,
      invitedBy,
      status: 'active',
      joinedAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      feedbackCount: 0,
      supportTicketsCount: 0
    };
    
    this.betaUsers.set(userId, betaUser);
    await this.storageManager.put(`beta-user:${userId}`, betaUser);
    
    this.emit('beta-user:registered', betaUser);
    
    return betaUser;
  }
  
  /**
   * Submit feedback
   */
  async submitFeedback(feedbackSpec) {
    const {
      userId,
      category, // bug, feature, improvement, question
      title,
      description,
      rating = null, // 1-5
      metadata = {}
    } = feedbackSpec;
    
    const feedback = {
      id: `feedback-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      category,
      title,
      description,
      rating,
      metadata,
      status: 'new',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    this.feedback.push(feedback);
    await this.storageManager.put(`beta-feedback:${feedback.id}`, feedback);
    
    // Update user feedback count
    const user = this.betaUsers.get(userId);
    if (user) {
      user.feedbackCount++;
      user.lastActiveAt = new Date().toISOString();
      await this.storageManager.put(`beta-user:${userId}`, user);
    }
    
    this.emit('feedback:submitted', feedback);
    
    return feedback;
  }
  
  /**
   * Create support ticket
   */
  async createSupportTicket(ticketSpec) {
    const {
      userId,
      subject,
      description,
      priority = 'medium', // low, medium, high, urgent
      category = 'general'
    } = ticketSpec;
    
    const ticket = {
      id: `ticket-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      subject,
      description,
      priority,
      category,
      status: 'open',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      responses: []
    };
    
    this.supportTickets.set(ticket.id, ticket);
    await this.storageManager.put(`beta-ticket:${ticket.id}`, ticket);
    
    // Update user ticket count
    const user = this.betaUsers.get(userId);
    if (user) {
      user.supportTicketsCount++;
      await this.storageManager.put(`beta-user:${userId}`, user);
    }
    
    this.emit('ticket:created', ticket);
    
    return ticket;
  }
  
  /**
   * Get beta statistics
   */
  async getStatistics() {
    const activeUsers = Array.from(this.betaUsers.values()).filter(u => u.status === 'active');
    const totalFeedback = this.feedback.length;
    const openTickets = Array.from(this.supportTickets.values()).filter(t => t.status === 'open').length;
    
    const feedbackByCategory = {};
    for (const f of this.feedback) {
      feedbackByCategory[f.category] = (feedbackByCategory[f.category] || 0) + 1;
    }
    
    const averageRating = this.feedback
      .filter(f => f.rating !== null)
      .reduce((sum, f) => sum + f.rating, 0) / 
      Math.max(this.feedback.filter(f => f.rating !== null).length, 1);
    
    return {
      users: {
        total: this.betaUsers.size,
        active: activeUsers.length
      },
      feedback: {
        total: totalFeedback,
        byCategory: feedbackByCategory,
        averageRating: averageRating.toFixed(2)
      },
      support: {
        openTickets,
        totalTickets: this.supportTickets.size
      },
      satisfaction: averageRating >= 4 ? 'high' : averageRating >= 3 ? 'medium' : 'low'
    };
  }
  
  /**
   * List beta users
   */
  async listBetaUsers(filters = {}) {
    let users = Array.from(this.betaUsers.values());
    
    if (filters.status) {
      users = users.filter(u => u.status === filters.status);
    }
    
    return users.sort((a, b) => new Date(b.joinedAt) - new Date(a.joinedAt));
  }
  
  /**
   * List feedback
   */
  async listFeedback(filters = {}) {
    let feedback = [...this.feedback];
    
    if (filters.category) {
      feedback = feedback.filter(f => f.category === filters.category);
    }
    
    if (filters.status) {
      feedback = feedback.filter(f => f.status === filters.status);
    }
    
    if (filters.userId) {
      feedback = feedback.filter(f => f.userId === filters.userId);
    }
    
    return feedback.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
}

// Singleton instance
let betaProgramInstance = null;

export function getBetaProgram() {
  if (!betaProgramInstance) {
    betaProgramInstance = new BetaProgram();
  }
  return betaProgramInstance;
}

