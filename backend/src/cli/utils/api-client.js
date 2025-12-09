/**
 * API Client Utility for CLI
 */

import fetch from 'node-fetch';

const API_BASE = process.env.API_BASE || 'http://localhost:3001/api';

/**
 * Make API request
 */
export async function apiRequest(method, path, body = null) {
  try {
    const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
    
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
    };

    if (body) {
      options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || `HTTP ${response.status}: ${response.statusText}`);
    }

    return data;
  } catch (err) {
    if (err.code === 'ECONNREFUSED') {
      throw new Error('Cannot connect to Local Cloud API. Is the server running?');
    }
    throw err;
  }
}

