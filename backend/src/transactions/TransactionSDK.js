/**
 * JavaScript SDK for Distributed Transactions
 */

export class Transaction {
  constructor(txId, txManager, apiBaseUrl = '/api/tx') {
    this.txId = txId;
    this.txManager = txManager;
    this.apiBaseUrl = apiBaseUrl;
    this.status = 'active';
  }

  /**
   * Add participant to transaction
   */
  async addParticipant(participant) {
    const response = await fetch(`${this.apiBaseUrl}/${this.txId}/participants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(participant)
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to add participant');
    }

    return await response.json();
  }

  /**
   * Add operation to transaction
   */
  async addOperation(operation) {
    const response = await fetch(`${this.apiBaseUrl}/${this.txId}/operations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(operation)
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to add operation');
    }

    return await response.json();
  }

  /**
   * Add compensation function (Saga)
   */
  async addCompensation(compensation) {
    const response = await fetch(`${this.apiBaseUrl}/${this.txId}/compensations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(compensation)
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to add compensation');
    }

    return await response.json();
  }

  /**
   * Commit transaction
   */
  async commit() {
    const response = await fetch(`${this.apiBaseUrl}/${this.txId}/commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Transaction commit failed');
    }

    this.status = 'committed';
    return await response.json();
  }

  /**
   * Abort transaction
   */
  async abort() {
    const response = await fetch(`${this.apiBaseUrl}/${this.txId}/abort`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Transaction abort failed');
    }

    this.status = 'aborted';
    return await response.json();
  }

  /**
   * Get transaction status
   */
  async getStatus() {
    const response = await fetch(`${this.apiBaseUrl}/${this.txId}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to get transaction status');
    }

    const data = await response.json();
    this.status = data.transaction?.status || this.status;
    return data.transaction;
  }
}

/**
 * Transaction Manager SDK
 */
export class TransactionManagerSDK {
  constructor(apiBaseUrl = '/api/tx') {
    this.apiBaseUrl = apiBaseUrl;
  }

  /**
   * Begin a new transaction
   */
  async begin(options = {}) {
    const { timeout, isolation, mode } = options;

    const response = await fetch(`${this.apiBaseUrl}/begin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        timeout: timeout || 30000,
        isolation: isolation || 'read-committed',
        mode: mode || '2pc'
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to begin transaction');
    }

    const data = await response.json();
    return new Transaction(data.txId, this, this.apiBaseUrl);
  }

  /**
   * Get transaction by ID
   */
  async getTransaction(txId) {
    const response = await fetch(`${this.apiBaseUrl}/${txId}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Transaction not found');
    }

    const data = await response.json();
    const tx = new Transaction(data.transaction.id, this, this.apiBaseUrl);
    tx.status = data.transaction.status;
    return tx;
  }
}

// Export singleton instance
export const transactionManager = new TransactionManagerSDK();

// Export for Node.js usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Transaction, TransactionManagerSDK, transactionManager };
}

