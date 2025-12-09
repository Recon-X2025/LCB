/**
 * Event Bus Client
 */

export class EventBusClient {
  constructor(
    private baseUrl: string,
    private headers: Record<string, string>,
    private tenant?: string
  ) {}

  /**
   * Publish an event
   */
  async publish(topic: string, event: string, data: any = {}): Promise<any> {
    const response = await fetch(`${this.baseUrl}/event-bus/${topic}/publish`, {
      method: 'POST',
      headers: this.headers,
      credentials: 'include',
      body: JSON.stringify({ event, data })
    });
    
    if (!response.ok) {
      throw new Error(`Failed to publish event: ${response.statusText}`);
    }
    
    return await response.json() as any;
  }

  /**
   * Subscribe to events (polling)
   */
  async subscribe(topic: string, since?: string): Promise<any[]> {
    const params = since ? `?since=${encodeURIComponent(since)}` : '';
    const response = await fetch(`${this.baseUrl}/event-bus/${topic}/subscribe${params}`, {
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Failed to subscribe to topic: ${response.statusText}`);
    }
    
    const data = await response.json() as { events?: any[] };
    return data.events || [];
  }

  /**
   * Get event history
   */
  async history(topic: string, limit: number = 100): Promise<any[]> {
    const response = await fetch(`${this.baseUrl}/event-bus/${topic}/history?limit=${limit}`, {
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Failed to get event history: ${response.statusText}`);
    }
    
    const data = await response.json() as { events?: any[] };
    return data.events || [];
  }
}

