/**
 * Function Client
 */

export class FunctionClient {
  constructor(
    private baseUrl: string,
    private headers: Record<string, string>,
    private tenant?: string
  ) {}

  /**
   * Invoke a function
   */
  async invoke(functionName: string, params: any = {}): Promise<any> {
    const response = await fetch(`${this.baseUrl}/function-runner/${functionName}/execute`, {
      method: 'POST',
      headers: this.headers,
      credentials: 'include',
      body: JSON.stringify({ params })
    });
    
    if (!response.ok) {
      throw new Error(`Failed to invoke function ${functionName}: ${response.statusText}`);
    }
    
    const data = await response.json() as { result: any };
    return data.result;
  }

  /**
   * Register a function
   */
  async register(name: string, code: string, runtime: string = 'nodejs'): Promise<void> {
    const response = await fetch(`${this.baseUrl}/function-runner/register`, {
      method: 'POST',
      headers: this.headers,
      credentials: 'include',
      body: JSON.stringify({ name, code, runtime })
    });
    
    if (!response.ok) {
      throw new Error(`Failed to register function: ${response.statusText}`);
    }
  }

  /**
   * Get function info
   */
  async get(functionName: string): Promise<any> {
    const response = await fetch(`${this.baseUrl}/function-runner/${functionName}`, {
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Failed to get function info: ${response.statusText}`);
    }
    
    return await response.json() as any;
  }

  /**
   * Delete a function
   */
  async delete(functionName: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/function-runner/${functionName}`, {
      method: 'DELETE',
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Failed to delete function: ${response.statusText}`);
    }
  }
}

