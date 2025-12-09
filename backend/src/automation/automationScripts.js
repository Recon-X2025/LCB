/**
 * Automation Scripts - Manages automation script metadata and storage
 */

import { readFile, writeFile, mkdir, readdir, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import crypto from 'crypto';

export class AutomationScripts {
  constructor(automationsPath = './automations') {
    this.automationsPath = automationsPath;
  }

  /**
   * Initialize scripts directory
   */
  async initialize() {
    await mkdir(this.automationsPath, { recursive: true });
  }

  /**
   * Get script path
   */
  getScriptPath(scriptId) {
    return join(this.automationsPath, scriptId);
  }

  /**
   * Create a new automation script
   * @param {object} config - Script configuration
   * @returns {Promise<object>} - Created script info
   */
  async createScript(config) {
    const {
      id,
      name,
      description = '',
      code,
      schedule = null,
      enabled = false,
      tenant = 'default'
    } = config;

    if (!id || !name || !code) {
      throw new Error('id, name, and code are required');
    }

    const scriptPath = this.getScriptPath(id);
    await mkdir(scriptPath, { recursive: true });

    // Write script code
    const scriptFile = join(scriptPath, 'script.js');
    await writeFile(scriptFile, code, 'utf-8');

    // Write config
    const configFile = join(scriptPath, 'config.json');
    const scriptConfig = {
      id,
      name,
      description,
      schedule,
      enabled,
      tenant,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    await writeFile(configFile, JSON.stringify(scriptConfig, null, 2), 'utf-8');

    return scriptConfig;
  }

  /**
   * Get script by ID
   * @param {string} scriptId - Script ID
   * @returns {Promise<object|null>} - Script info with code
   */
  async getScript(scriptId) {
    const scriptPath = this.getScriptPath(scriptId);
    const configFile = join(scriptPath, 'config.json');
    const scriptFile = join(scriptPath, 'script.js');

    if (!existsSync(configFile) || !existsSync(scriptFile)) {
      return null;
    }

    const config = JSON.parse(await readFile(configFile, 'utf-8'));
    const code = await readFile(scriptFile, 'utf-8');

    return {
      ...config,
      code
    };
  }

  /**
   * List all scripts
   * @param {string} tenant - Tenant identifier (optional)
   * @returns {Promise<Array>} - Array of script configs (without code)
   */
  async listScripts(tenant = null) {
    if (!existsSync(this.automationsPath)) {
      return [];
    }

    const entries = await readdir(this.automationsPath, { withFileTypes: true });
    const scripts = [];

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const configFile = join(this.automationsPath, entry.name, 'config.json');
        if (existsSync(configFile)) {
          const config = JSON.parse(await readFile(configFile, 'utf-8'));
          if (!tenant || config.tenant === tenant) {
            scripts.push(config);
          }
        }
      }
    }

    return scripts;
  }

  /**
   * Update script
   * @param {string} scriptId - Script ID
   * @param {object} updates - Updates to apply
   * @returns {Promise<object>} - Updated script config
   */
  async updateScript(scriptId, updates) {
    const scriptPath = this.getScriptPath(scriptId);
    const configFile = join(scriptPath, 'config.json');

    if (!existsSync(configFile)) {
      throw new Error(`Script ${scriptId} not found`);
    }

    const config = JSON.parse(await readFile(configFile, 'utf-8'));
    const updated = {
      ...config,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    // Update code if provided
    if (updates.code !== undefined) {
      const scriptFile = join(scriptPath, 'script.js');
      await writeFile(scriptFile, updates.code, 'utf-8');
      delete updated.code; // Don't store code in config
    }

    await writeFile(configFile, JSON.stringify(updated, null, 2), 'utf-8');

    return updated;
  }

  /**
   * Delete script
   * @param {string} scriptId - Script ID
   * @returns {Promise<boolean>} - True if deleted
   */
  async deleteScript(scriptId) {
    const scriptPath = this.getScriptPath(scriptId);
    
    if (!existsSync(scriptPath)) {
      return false;
    }

    await rm(scriptPath, { recursive: true, force: true });
    return true;
  }

  /**
   * Enable script
   * @param {string} scriptId - Script ID
   * @returns {Promise<object>} - Updated script config
   */
  async enableScript(scriptId) {
    return await this.updateScript(scriptId, { enabled: true });
  }

  /**
   * Disable script
   * @param {string} scriptId - Script ID
   * @returns {Promise<object>} - Updated script config
   */
  async disableScript(scriptId) {
    return await this.updateScript(scriptId, { enabled: false });
  }
}

// Singleton instance
let scriptsInstance = null;

/**
 * Get the global automation scripts instance
 * @returns {AutomationScripts}
 */
export function getAutomationScripts() {
  if (!scriptsInstance) {
    scriptsInstance = new AutomationScripts();
  }
  return scriptsInstance;
}

