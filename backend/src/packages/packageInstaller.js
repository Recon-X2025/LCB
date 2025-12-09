/**
 * Package Installer - Handles package installation and removal
 */

import { copyFile, mkdir, readdir, stat, rm } from 'fs/promises';
import { join, basename, dirname } from 'path';
import { existsSync } from 'fs';
import { getPackageRegistry } from './packageRegistry.js';
import { getPackageCompiler } from './packageCompiler.js';
import { getFunctionRuntime } from '../compute/FunctionRuntime.js';
import { getPluginRegistry } from '../plugins/PluginRegistry.js';

export class PackageInstaller {
  constructor() {
    this.registry = getPackageRegistry();
    this.compiler = getPackageCompiler();
    this.packagesPath = './packages';
  }

  /**
   * Initialize installer
   */
  async initialize() {
    // Ensure packages directory exists
    await mkdir(this.packagesPath, { recursive: true });
  }

  /**
   * Install a package from a path
   * @param {string} sourcePath - Path to package directory
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Installed package info
   */
  async install(sourcePath, tenant = 'default') {
    // Validate source path
    if (!existsSync(sourcePath)) {
      throw new Error(`Package path does not exist: ${sourcePath}`);
    }

    // Validate package structure
    const packageInfo = await this.compiler.validatePackage(sourcePath);

    // Check if package is already installed
    const existing = await this.registry.get(packageInfo.name, tenant);
    if (existing) {
      throw new Error(`Package ${packageInfo.name} is already installed`);
    }

    // Create package installation directory
    const installPath = join(this.packagesPath, packageInfo.name);
    await mkdir(installPath, { recursive: true });

    // Copy package files
    await this.copyPackageFiles(sourcePath, installPath);

    // Register package
    const installedPackage = await this.registry.register({
      name: packageInfo.name,
      version: packageInfo.version,
      path: installPath,
      exports: packageInfo.exports,
      enabled: true,
      tenant
    });

    // Execute install lifecycle hook if plugin
    if (packageInfo.localcloud?.plugin) {
      try {
        const { getPluginLifecycle } = await import('../core/PluginLifecycle.js');
        const lifecycle = getPluginLifecycle();
        await lifecycle.initialize();
        await lifecycle.onInstall(
          packageInfo.localcloud.id || packageInfo.name,
          installPath,
          packageInfo.localcloud.config || {}
        );
      } catch (err) {
        console.warn(`Failed to execute install hook for plugin ${packageInfo.name}:`, err.message);
      }
    }

    // Activate package exports (if enabled)
    if (installedPackage.enabled) {
      await this.activatePackage(installedPackage);
    }

    return installedPackage;
  }

  /**
   * Copy package files to installation directory
   * @param {string} sourcePath - Source directory
   * @param {string} destPath - Destination directory
   */
  async copyPackageFiles(sourcePath, destPath) {
    const entries = await readdir(sourcePath, { withFileTypes: true });

    for (const entry of entries) {
      const sourceEntry = join(sourcePath, entry.name);
      const destEntry = join(destPath, entry.name);

      if (entry.isDirectory()) {
        // Skip node_modules and other common directories
        if (entry.name === 'node_modules' || entry.name === '.git') {
          continue;
        }
        await mkdir(destEntry, { recursive: true });
        await this.copyPackageFiles(sourceEntry, destEntry);
      } else if (entry.isFile()) {
        // Skip certain files
        if (entry.name.startsWith('.') && entry.name !== '.gitignore') {
          continue;
        }
        await copyFile(sourceEntry, destEntry);
      }
    }
  }

  /**
   * Activate package exports
   * @param {object} pkg - Package info
   */
  async activatePackage(pkg) {
    // Register functions
    if (pkg.exports.functions && pkg.exports.functions.length > 0) {
      try {
        const functionRuntime = getFunctionRuntime();
        if (functionRuntime) {
          for (const functionPath of pkg.exports.functions) {
            // Load and register function
            // This would require reading the function file and registering it
            console.log(`  → Activating function: ${functionPath}`);
          }
        }
      } catch (err) {
        console.warn(`Failed to activate functions for package ${pkg.name}:`, err.message);
      }
    }

    // Register routes
    if (pkg.exports.routes && pkg.exports.routes.length > 0) {
      try {
        // Routes would be registered with Fastify
        // This would require access to the Fastify instance
        console.log(`  → Activating ${pkg.exports.routes.length} routes for package ${pkg.name}`);
      } catch (err) {
        console.warn(`Failed to activate routes for package ${pkg.name}:`, err.message);
      }
    }

    // Register widgets
    if (pkg.exports.widgets && pkg.exports.widgets.length > 0) {
      try {
        // Widgets would be registered with the frontend
        console.log(`  → Activating ${pkg.exports.widgets.length} widgets for package ${pkg.name}`);
      } catch (err) {
        console.warn(`Failed to activate widgets for package ${pkg.name}:`, err.message);
      }
    }
  }

  /**
   * Deactivate package exports
   * @param {object} pkg - Package info
   */
  async deactivatePackage(pkg) {
    // Unregister functions, routes, widgets
    console.log(`  → Deactivating package ${pkg.name}`);
  }

  /**
   * Remove a package
   * @param {string} name - Package name
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<boolean>} - True if removed
   */
  async remove(name, tenant = 'default') {
    const pkg = await this.registry.get(name, tenant);
    if (!pkg) {
      return false;
    }

    // Execute uninstall lifecycle hook if plugin
    const packageInfo = await this.compiler.validatePackage(pkg.path).catch(() => null);
    if (packageInfo?.localcloud?.plugin) {
      try {
        const { getPluginLifecycle } = await import('../core/PluginLifecycle.js');
        const lifecycle = getPluginLifecycle();
        await lifecycle.initialize();
        await lifecycle.onUninstall(
          packageInfo.localcloud.id || name,
          pkg.path
        );
      } catch (err) {
        console.warn(`Failed to execute uninstall hook for plugin ${name}:`, err.message);
      }
    }

    // Deactivate package first
    if (pkg.enabled) {
      await this.deactivatePackage(pkg);
    }

    // Remove package directory
    if (existsSync(pkg.path)) {
      await rm(pkg.path, { recursive: true, force: true });
    }

    // Remove from registry
    await this.registry.remove(name, tenant);

    return true;
  }

  /**
   * Enable a package
   * @param {string} name - Package name
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Updated package
   */
  async enable(name, tenant = 'default') {
    const pkg = await this.registry.enable(name, tenant);
    
    // Execute enable lifecycle hook if plugin
    const packageInfo = await this.compiler.validatePackage(pkg.path).catch(() => null);
    if (packageInfo?.localcloud?.plugin) {
      try {
        const { getPluginLifecycle } = await import('../core/PluginLifecycle.js');
        const lifecycle = getPluginLifecycle();
        await lifecycle.initialize();
        await lifecycle.onEnable(
          packageInfo.localcloud.id || name,
          packageInfo.localcloud.config || {}
        );
      } catch (err) {
        console.warn(`Failed to execute enable hook for plugin ${name}:`, err.message);
      }
    }
    
    await this.activatePackage(pkg);
    return pkg;
  }

  /**
   * Disable a package
   * @param {string} name - Package name
   * @param {string} tenant - Tenant identifier
   * @returns {Promise<object>} - Updated package
   */
  async disable(name, tenant = 'default') {
    const pkg = await this.registry.get(name, tenant);
    if (pkg && pkg.enabled) {
      await this.deactivatePackage(pkg);
      
      // Execute disable lifecycle hook if plugin
      const packageInfo = await this.compiler.validatePackage(pkg.path).catch(() => null);
      if (packageInfo?.localcloud?.plugin) {
        try {
          const { getPluginLifecycle } = await import('../core/PluginLifecycle.js');
          const lifecycle = getPluginLifecycle();
          await lifecycle.initialize();
          await lifecycle.onDisable(
            packageInfo.localcloud.id || name,
            packageInfo.localcloud.config || {}
          );
        } catch (err) {
          console.warn(`Failed to execute disable hook for plugin ${name}:`, err.message);
        }
      }
    }
    return await this.registry.disable(name, tenant);
  }
}

// Singleton instance
let installerInstance = null;

/**
 * Get the global package installer instance
 * @returns {PackageInstaller}
 */
export function getPackageInstaller() {
  if (!installerInstance) {
    installerInstance = new PackageInstaller();
  }
  return installerInstance;
}

