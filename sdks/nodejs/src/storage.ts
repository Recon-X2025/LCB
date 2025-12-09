/**
 * Storage Client
 */

export class StorageClient {
  constructor(
    private baseUrl: string,
    private headers: Record<string, string>,
    private tenant?: string
  ) {}

  /**
   * Get a value from storage
   */
  async get(key: string): Promise<any> {
    const response = await fetch(`${this.baseUrl}/kv-store/${key}`, {
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Failed to get key ${key}: ${response.statusText}`);
    }
    
    const data = await response.json() as { value: any };
    return data.value;
  }

  /**
   * Set a value in storage
   */
  async set(key: string, value: any): Promise<void> {
    const response = await fetch(`${this.baseUrl}/kv-store/${key}`, {
      method: 'POST',
      headers: this.headers,
      credentials: 'include',
      body: JSON.stringify({ value })
    });
    
    if (!response.ok) {
      throw new Error(`Failed to set key ${key}: ${response.statusText}`);
    }
  }

  /**
   * Delete a key from storage
   */
  async delete(key: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/kv-store/${key}`, {
      method: 'DELETE',
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Failed to delete key ${key}: ${response.statusText}`);
    }
  }

  /**
   * List keys with optional prefix
   */
  async list(prefix: string = ''): Promise<string[]> {
    const params = prefix ? `?prefix=${encodeURIComponent(prefix)}` : '';
    const response = await fetch(`${this.baseUrl}/kv-store${params}`, {
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Failed to list keys: ${response.statusText}`);
    }
    
    const data = await response.json() as { keys?: string[] };
    return data.keys || [];
  }

  /**
   * Check if a key exists
   */
  async has(key: string): Promise<boolean> {
    try {
      await this.get(key);
      return true;
    } catch {
      return false;
    }
  }
}

