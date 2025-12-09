/**
 * Queue Client
 */

export class QueueClient {
  constructor(
    private baseUrl: string,
    private headers: Record<string, string>,
    private tenant?: string
  ) {}

  /**
   * Enqueue a message
   */
  async enqueue(queueName: string, message: any, priority: number = 0): Promise<any> {
    const response = await fetch(`${this.baseUrl}/queue/${queueName}/enqueue`, {
      method: 'POST',
      headers: this.headers,
      credentials: 'include',
      body: JSON.stringify({ message, priority })
    });
    
    if (!response.ok) {
      throw new Error(`Failed to enqueue message: ${response.statusText}`);
    }
    
    return await response.json() as any;
  }

  /**
   * Dequeue a message
   */
  async dequeue(queueName: string): Promise<any> {
    const response = await fetch(`${this.baseUrl}/queue/${queueName}/dequeue`, {
      method: 'POST',
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Failed to dequeue message: ${response.statusText}`);
    }
    
    const data = await response.json() as { message?: any };
    return data.message || null;
  }

  /**
   * Peek at the next message without removing it
   */
  async peek(queueName: string): Promise<any> {
    const response = await fetch(`${this.baseUrl}/queue/${queueName}/peek`, {
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Failed to peek queue: ${response.statusText}`);
    }
    
    const data = await response.json() as { message?: any };
    return data.message || null;
  }

  /**
   * Get queue size
   */
  async size(queueName: string): Promise<number> {
    const response = await fetch(`${this.baseUrl}/queue/${queueName}/size`, {
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Failed to get queue size: ${response.statusText}`);
    }
    
    const data = await response.json() as { size?: number };
    return data.size || 0;
  }
}

