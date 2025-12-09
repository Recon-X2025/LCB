import http from 'http';
import { URL } from 'url';
import chalk from 'chalk';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';

const API_BASE = process.env.LCB_API_URL || 'http://localhost:3001';

/**
 * Get API base URL from config or environment
 */
async function getApiBase() {
  const configPath = join(process.cwd(), 'config.json');
  if (existsSync(configPath)) {
    try {
      const configContent = await readFile(configPath, 'utf-8');
      const config = JSON.parse(configContent);
      const port = config.server?.port || 3001;
      const host = config.server?.host || '0.0.0.0';
      return `http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`;
    } catch (err) {
      // Fall back to default
    }
  }
  return API_BASE;
}

/**
 * Makes an HTTP request to the backend API.
 * Handles JSON parsing and error responses.
 * @param {string} method - HTTP method (GET, POST, etc.)
 * @param {string} path - API path (e.g., /health, /api/services)
 * @param {object} [data=null] - Request body data for POST/PUT
 * @param {object} [headers={}] - Additional headers
 * @returns {Promise<object>} - Parsed JSON response
 */
export async function apiRequest(method, path, data = null, headers = {}) {
  const baseUrl = await getApiBase();
  const url = new URL(path, baseUrl);
  
  return new Promise((resolve, reject) => {
    const options = {
      hostname: url.hostname,
      port: url.port || 3001,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let responseData = '';
      res.on('data', chunk => responseData += chunk);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(JSON.parse(responseData));
          } catch {
            resolve(responseData); // Handle non-JSON responses
          }
        } else {
          try {
            const error = JSON.parse(responseData);
            reject(new Error(error.error || `HTTP ${res.statusCode}`));
          } catch {
            reject(new Error(`HTTP ${res.statusCode}: ${responseData || 'Unknown error'}`));
          }
        }
      });
    });

    req.on('error', reject);
    req.setTimeout(10000, () => { // 10 second timeout
      req.destroy();
      reject(new Error('Request timeout'));
    });

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

/**
 * Check if backend server is running
 */
export async function checkServerHealth() {
  try {
    await apiRequest('GET', '/health');
    return true;
  } catch {
    return false;
  }
}

export { chalk };

