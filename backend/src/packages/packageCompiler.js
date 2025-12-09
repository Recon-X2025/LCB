/**
 * Package Compiler - Processes and validates package structure
 */

import { readdir, stat, readFile } from 'fs/promises';
import { join, basename, extname } from 'path';
import { existsSync } from 'fs';

export class PackageCompiler {
  constructor() {
    this.packagesPath = './packages';
  }

  /**
   * Validate package structure
   * @param {string} packagePath - Path to package directory
   * @returns {Promise<object>} - Package metadata
   */
  async validatePackage(packagePath) {
    // Check if package.json exists
    const packageJsonPath = join(packagePath, 'package.json');
    if (!existsSync(packageJsonPath)) {
      throw new Error('package.json not found in package directory');
    }

    // Read package.json
    const packageJsonContent = await readFile(packageJsonPath, 'utf-8');
    let packageJson;
    try {
      packageJson = JSON.parse(packageJsonContent);
    } catch (err) {
      throw new Error('Invalid package.json: ' + err.message);
    }

    // Validate required fields
    if (!packageJson.name) {
      throw new Error('package.json must have a "name" field');
    }
    if (!packageJson.version) {
      throw new Error('package.json must have a "version" field');
    }

    // Discover exports
    const exports = await this.discoverExports(packagePath);

    return {
      name: packageJson.name,
      version: packageJson.version,
      description: packageJson.description || '',
      author: packageJson.author || '',
      exports
    };
  }

  /**
   * Discover package exports (lib, functions, widgets, routes)
   * @param {string} packagePath - Path to package directory
   * @returns {Promise<object>} - Exports object
   */
  async discoverExports(packagePath) {
    const exports = {
      lib: [],
      functions: [],
      widgets: [],
      routes: []
    };

    // Discover lib modules
    const libPath = join(packagePath, 'lib');
    if (existsSync(libPath)) {
      exports.lib = await this.discoverModules(libPath, 'lib');
    }

    // Discover functions
    const functionsPath = join(packagePath, 'functions');
    if (existsSync(functionsPath)) {
      exports.functions = await this.discoverModules(functionsPath, 'functions');
    }

    // Discover widgets
    const widgetsPath = join(packagePath, 'widgets');
    if (existsSync(widgetsPath)) {
      exports.widgets = await this.discoverModules(widgetsPath, 'widgets');
    }

    // Discover routes
    const routesPath = join(packagePath, 'routes');
    if (existsSync(routesPath)) {
      exports.routes = await this.discoverModules(routesPath, 'routes');
    }

    return exports;
  }

  /**
   * Discover modules in a directory
   * @param {string} dirPath - Directory path
   * @param {string} type - Module type (lib, functions, widgets, routes)
   * @returns {Promise<Array>} - Array of module paths
   */
  async discoverModules(dirPath, type) {
    const modules = [];

    try {
      const entries = await readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = join(dirPath, entry.name);

        if (entry.isDirectory()) {
          // Recursively discover modules in subdirectories
          const subModules = await this.discoverModules(fullPath, type);
          modules.push(...subModules);
        } else if (entry.isFile()) {
          // Check if it's a valid module file
          const ext = extname(entry.name);
          if (type === 'lib' && (ext === '.js' || ext === '.mjs')) {
            modules.push(fullPath);
          } else if (type === 'functions' && (ext === '.js' || ext === '.py')) {
            modules.push(fullPath);
          } else if (type === 'widgets' && (ext === '.jsx' || ext === '.js')) {
            modules.push(fullPath);
          } else if (type === 'routes' && ext === '.js') {
            modules.push(fullPath);
          }
        }
      }
    } catch (err) {
      console.warn(`Failed to discover modules in ${dirPath}:`, err.message);
    }

    return modules;
  }

  /**
   * Get package exports summary
   * @param {object} exports - Exports object
   * @returns {object} - Summary of exports
   */
  getExportsSummary(exports) {
    return {
      lib: exports.lib?.length || 0,
      functions: exports.functions?.length || 0,
      widgets: exports.widgets?.length || 0,
      routes: exports.routes?.length || 0
    };
  }
}

// Singleton instance
let compilerInstance = null;

/**
 * Get the global package compiler instance
 * @returns {PackageCompiler}
 */
export function getPackageCompiler() {
  if (!compilerInstance) {
    compilerInstance = new PackageCompiler();
  }
  return compilerInstance;
}

