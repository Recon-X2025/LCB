/**
 * Auth Client
 */

export interface LoginCredentials {
  username: string;
  password: string;
  tenant?: string;
  totpToken?: string;
}

export interface AuthToken {
  token: string;
  expiresAt?: string;
}

export class AuthClient {
  private token: string | null = null;

  constructor(
    private baseUrl: string,
    private headers: Record<string, string>
  ) {}

  /**
   * Login and get authentication token
   */
  async login(credentials: LoginCredentials): Promise<AuthToken> {
    const response = await fetch(`${this.baseUrl}/auth/login`, {
      method: 'POST',
      headers: this.headers,
      credentials: 'include',
      body: JSON.stringify(credentials)
    });
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: response.statusText })) as { error?: string };
      throw new Error(`Login failed: ${error.error || response.statusText}`);
    }
    
    const data = await response.json() as { token: string; expiresAt?: string };
    this.token = data.token;
    return { token: data.token, expiresAt: data.expiresAt };
  }

  /**
   * Logout
   */
  async logout(): Promise<void> {
    const response = await fetch(`${this.baseUrl}/auth/logout`, {
      method: 'POST',
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Logout failed: ${response.statusText}`);
    }
    
    this.token = null;
  }

  /**
   * Get current user info
   */
  async me(): Promise<any> {
    const response = await fetch(`${this.baseUrl}/auth/me`, {
      headers: this.headers,
      credentials: 'include'
    });
    
    if (!response.ok) {
      throw new Error(`Failed to get user info: ${response.statusText}`);
    }
    
    return await response.json();
  }

  /**
   * Set authentication token
   */
  setToken(token: string): void {
    this.token = token;
    this.headers['Authorization'] = `Bearer ${token}`;
  }

  /**
   * Get current token
   */
  getToken(): string | null {
    return this.token;
  }
}

