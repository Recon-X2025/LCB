import { readFile, mkdir, readdir, stat, copyFile } from 'fs/promises';
import { join, dirname, basename, extname } from 'path';
import { existsSync } from 'fs';
import { fileURLToPath } from 'url';
import AdmZip from 'adm-zip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Plugin Installer - Handles plugin installation from zip files or directories
 */
export class PluginInstaller {
  constructor(pluginsPath) {
    this.pluginsPath = pluginsPath || join(__dirname, '../../plugins');
  }

  /**
   * Install plugin from zip file or directory
   */
  async install(sourcePath) {
    // Ensure plugins directory exists
    if (!existsSync(this.pluginsPath)) {
      await mkdir(this.pluginsPath, { recursive: true });
    }

    // Check if source is a directory or file
    const sourceStat = await stat(sourcePath);
    
    if (sourceStat.isDirectory()) {
      return await this.installFromDirectory(sourcePath);
    } else if (sourceStat.isFile()) {
      const ext = extname(sourcePath).toLowerCase();
      if (ext === '.zip') {
        return await this.installFromZip(sourcePath);
      } else {
        throw new Error(`Unsupported file type: ${ext}`);
      }
    } else {
      throw new Error('Source path is neither a file nor a directory');
    }
  }

  /**
   * Install plugin from directory
   */
  async installFromDirectory(sourcePath) {
    // Validate plugin structure
    const manifestPath = join(sourcePath, 'manifest.json');
    if (!existsSync(manifestPath)) {
      throw new Error('Plugin directory must contain manifest.json');
    }

    // Read manifest to get plugin ID
    const manifestContent = await readFile(manifestPath, 'utf-8');
    const manifest = JSON.parse(manifestContent);
    const pluginId = manifest.id || basename(sourcePath);

    // Copy to plugins directory
    const targetPath = join(this.pluginsPath, pluginId);
    
    if (existsSync(targetPath)) {
      throw new Error(`Plugin ${pluginId} already exists`);
    }

    await this.copyDirectory(sourcePath, targetPath);
    
    return {
      pluginId,
      path: targetPath,
      manifest
    };
  }

  /**
   * Install plugin from zip file
   */
  async installFromZip(zipPath) {
    try {
      const zip = new AdmZip(zipPath);
      const zipEntries = zip.getEntries();

      // Find manifest.json in zip
      const manifestEntry = zipEntries.find(entry => 
        entry.entryName === 'manifest.json' || 
        entry.entryName.endsWith('/manifest.json')
      );

      if (!manifestEntry) {
        throw new Error('Plugin zip must contain manifest.json');
      }

      // Read manifest
      const manifestContent = manifestEntry.getData().toString('utf-8');
      const manifest = JSON.parse(manifestContent);
      const pluginId = manifest.id || basename(zipPath, '.zip');

      // Extract to plugins directory
      const targetPath = join(this.pluginsPath, pluginId);
      
      if (existsSync(targetPath)) {
        throw new Error(`Plugin ${pluginId} already exists`);
      }

      // Extract zip
      zip.extractAllTo(targetPath, true);
      
      return {
        pluginId,
        path: targetPath,
        manifest
      };
    } catch (err) {
      if (err.message.includes('already exists')) {
        throw err;
      }
      throw new Error(`Failed to extract plugin zip: ${err.message}`);
    }
  }

  /**
   * Copy directory recursively
   */
  async copyDirectory(source, target) {
    await mkdir(target, { recursive: true });
    
    const entries = await readdir(source, { withFileTypes: true });
    
    for (const entry of entries) {
      const sourcePath = join(source, entry.name);
      const targetPath = join(target, entry.name);
      
      if (entry.isDirectory()) {
        await this.copyDirectory(sourcePath, targetPath);
      } else {
        await copyFile(sourcePath, targetPath);
      }
    }
  }
}

/**
 * Install plugin (convenience function)
 */
export async function installPlugin(sourcePath) {
  const installer = new PluginInstaller();
  return await installer.install(sourcePath);
}

