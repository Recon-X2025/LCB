/**
 * Function Versioning System
 * Manages function versions with metadata, checksums, and rollback capabilities
 */

import { readFile, writeFile, mkdir, readdir, stat } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import crypto from 'crypto';

export class FunctionVersioning {
  constructor(functionsPath = './functions') {
    this.functionsPath = functionsPath;
  }

  /**
   * Get all versions for a function
   * @param {string} functionId - Function identifier
   * @returns {Promise<Array>} - Array of version objects
   */
  async getVersions(functionId) {
    const functionPath = join(this.functionsPath, functionId);
    if (!existsSync(functionPath)) {
      return [];
    }

    const versions = [];
    const entries = await readdir(functionPath, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isDirectory() && entry.name.startsWith('v')) {
        const versionNum = parseInt(entry.name.substring(1));
        if (!isNaN(versionNum)) {
          const versionPath = join(functionPath, entry.name);
          const metadataPath = join(versionPath, 'metadata.json');
          
          if (existsSync(metadataPath)) {
            try {
              const metadata = JSON.parse(await readFile(metadataPath, 'utf-8'));
              versions.push({
                version: versionNum,
                ...metadata
              });
            } catch (err) {
              console.warn(`Failed to read metadata for ${functionId} v${versionNum}:`, err.message);
            }
          }
        }
      }
    }

    // Sort by version number (descending)
    return versions.sort((a, b) => b.version - a.version);
  }

  /**
   * Get a specific version
   * @param {string} functionId - Function identifier
   * @param {number} version - Version number
   * @returns {Promise<object|null>} - Version object or null
   */
  async getVersion(functionId, version) {
    const versionPath = join(this.functionsPath, functionId, `v${version}`);
    const metadataPath = join(versionPath, 'metadata.json');

    if (!existsSync(metadataPath)) {
      return null;
    }

    try {
      const metadata = JSON.parse(await readFile(metadataPath, 'utf-8'));
      const ext = metadata.language === 'python' ? '.py' : '.js';
      const codePath = join(versionPath, `function${ext}`);
      
      let code = null;
      if (existsSync(codePath)) {
        code = await readFile(codePath, 'utf-8');
      }

      return {
        version,
        ...metadata,
        code
      };
    } catch (err) {
      console.error(`Failed to read version ${functionId} v${version}:`, err.message);
      return null;
    }
  }

  /**
   * Get current active version
   * @param {string} functionId - Function identifier
   * @returns {Promise<number|null>} - Current version number or null
   */
  async getCurrentVersion(functionId) {
    const configPath = join(this.functionsPath, functionId, 'config.json');
    if (!existsSync(configPath)) {
      return null;
    }

    try {
      const config = JSON.parse(await readFile(configPath, 'utf-8'));
      return config.currentVersion || null;
    } catch (err) {
      return null;
    }
  }

  /**
   * Create a new version
   * @param {string} functionId - Function identifier
   * @param {string} code - Function code
   * @param {string} language - Function language
   * @param {object} options - Version options (author, changelog)
   * @returns {Promise<object>} - Created version object
   */
  async createVersion(functionId, code, language, options = {}) {
    const { author = 'system', changelog = '' } = options;

    // Calculate checksum
    const checksum = this.calculateChecksum(code);

    // Get next version number
    const versions = await this.getVersions(functionId);
    const nextVersion = versions.length > 0 ? Math.max(...versions.map(v => v.version)) + 1 : 1;

    // Create version directory
    const versionPath = join(this.functionsPath, functionId, `v${nextVersion}`);
    await mkdir(versionPath, { recursive: true });

    // Write function code
    const ext = language === 'python' ? '.py' : '.js';
    const codeFile = join(versionPath, `function${ext}`);
    await writeFile(codeFile, code, 'utf-8');

    // Create version metadata
    const metadata = {
      version: nextVersion,
      createdAt: new Date().toISOString(),
      checksum,
      author,
      changelog,
      language,
      codeSize: code.length
    };

    const metadataPath = join(versionPath, 'metadata.json');
    await writeFile(metadataPath, JSON.stringify(metadata, null, 2), 'utf-8');

    // Update function config to point to new version
    await this.setCurrentVersion(functionId, nextVersion);

    return metadata;
  }

  /**
   * Publish a version (make it current)
   * @param {string} functionId - Function identifier
   * @param {number} version - Version number to publish
   * @returns {Promise<object>} - Published version object
   */
  async publishVersion(functionId, version) {
    const versionData = await this.getVersion(functionId, version);
    if (!versionData) {
      throw new Error(`Version ${version} not found for function ${functionId}`);
    }

    // Update function config
    await this.setCurrentVersion(functionId, version);

    // Copy version code to main function file
    const functionPath = join(this.functionsPath, functionId);
    const ext = versionData.language === 'python' ? '.py' : '.js';
    const versionCodePath = join(functionPath, `v${version}`, `function${ext}`);
    const mainCodePath = join(functionPath, `function${ext}`);

    if (existsSync(versionCodePath)) {
      const code = await readFile(versionCodePath, 'utf-8');
      await writeFile(mainCodePath, code, 'utf-8');
    }

    return versionData;
  }

  /**
   * Rollback to a previous version
   * @param {string} functionId - Function identifier
   * @param {number} version - Version number to rollback to
   * @returns {Promise<object>} - Rolled back version object
   */
  async rollbackVersion(functionId, version) {
    return await this.publishVersion(functionId, version);
  }

  /**
   * Get diff between two versions
   * @param {string} functionId - Function identifier
   * @param {number} version1 - First version number
   * @param {number} version2 - Second version number (default: current)
   * @returns {Promise<object>} - Diff object
   */
  async getDiff(functionId, version1, version2 = null) {
    const v1 = await this.getVersion(functionId, version1);
    if (!v1) {
      throw new Error(`Version ${version1} not found`);
    }

    if (version2 === null) {
      const currentVersion = await this.getCurrentVersion(functionId);
      version2 = currentVersion || version1;
    }

    const v2 = await this.getVersion(functionId, version2);
    if (!v2) {
      throw new Error(`Version ${version2} not found`);
    }

    return {
      from: {
        version: v1.version,
        checksum: v1.checksum,
        createdAt: v1.createdAt
      },
      to: {
        version: v2.version,
        checksum: v2.checksum,
        createdAt: v2.createdAt
      },
      diff: this.calculateDiff(v1.code || '', v2.code || '')
    };
  }

  /**
   * Set current version in function config
   * @param {string} functionId - Function identifier
   * @param {number} version - Version number
   */
  async setCurrentVersion(functionId, version) {
    const configPath = join(this.functionsPath, functionId, 'config.json');
    
    let config = {};
    if (existsSync(configPath)) {
      try {
        config = JSON.parse(await readFile(configPath, 'utf-8'));
      } catch (err) {
        console.warn(`Failed to read config for ${functionId}:`, err.message);
      }
    }

    config.currentVersion = version;
    config.updatedAt = new Date().toISOString();

    await writeFile(configPath, JSON.stringify(config, null, 2), 'utf-8');
  }

  /**
   * Calculate checksum for code
   * @param {string} code - Function code
   * @returns {string} - SHA256 checksum
   */
  calculateChecksum(code) {
    return crypto.createHash('sha256').update(code).digest('hex');
  }

  /**
   * Calculate simple text diff
   * @param {string} oldCode - Old code
   * @param {string} newCode - New code
   * @returns {object} - Diff object with added/removed lines
   */
  calculateDiff(oldCode, newCode) {
    const oldLines = oldCode.split('\n');
    const newLines = newCode.split('\n');
    
    const diff = {
      added: [],
      removed: [],
      modified: []
    };

    // Simple line-by-line comparison
    const maxLines = Math.max(oldLines.length, newLines.length);
    for (let i = 0; i < maxLines; i++) {
      const oldLine = oldLines[i];
      const newLine = newLines[i];

      if (oldLine === undefined) {
        diff.added.push({ line: i + 1, content: newLine });
      } else if (newLine === undefined) {
        diff.removed.push({ line: i + 1, content: oldLine });
      } else if (oldLine !== newLine) {
        diff.modified.push({
          line: i + 1,
          old: oldLine,
          new: newLine
        });
      }
    }

    return diff;
  }

  /**
   * Get version code path
   * @param {string} functionId - Function identifier
   * @param {number} version - Version number
   * @param {string} language - Function language
   * @returns {string} - Path to version code file
   */
  getVersionCodePath(functionId, version, language) {
    const ext = language === 'python' ? '.py' : '.js';
    return join(this.functionsPath, functionId, `v${version}`, `function${ext}`);
  }
}

// Singleton instance
let versioningInstance = null;

/**
 * Get the global function versioning instance
 * @param {string} functionsPath - Path to functions directory
 * @returns {FunctionVersioning}
 */
export function getFunctionVersioning(functionsPath = './functions') {
  if (!versioningInstance) {
    versioningInstance = new FunctionVersioning(functionsPath);
  }
  return versioningInstance;
}

