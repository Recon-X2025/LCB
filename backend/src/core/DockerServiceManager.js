/**
 * Docker Service Manager - Manages Docker container services
 */

import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import { existsSync } from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const execAsync = promisify(exec);

// Helper to execute docker commands with proper argument handling
function execDocker(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn('docker', args, { stdio: 'pipe' });
    let stdout = '';
    let stderr = '';
    
    proc.stdout.on('data', (data) => { stdout += data.toString(); });
    proc.stderr.on('data', (data) => { stderr += data.toString(); });
    
    proc.on('close', (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(stderr || `Docker command failed with code ${code}`));
      }
    });
    
    proc.on('error', reject);
  });
}

class DockerServiceManager {
  constructor() {
    this.services = new Map(); // name -> service config
    // Use absolute paths for Docker volumes
    const projectRoot = join(__dirname, '..', '..', '..');
    this.servicesPath = join(projectRoot, 'data', 'docker-services');
    this.traefikConfigPath = join(projectRoot, 'traefik', 'dynamic.yml');
  }

  /**
   * Initialize the Docker service manager
   */
  async initialize() {
    // Create services directory
    if (!existsSync(this.servicesPath)) {
      await mkdir(this.servicesPath, { recursive: true });
    }

    // Create Traefik config directory
    const traefikDir = join(__dirname, '..', '..', '..', 'traefik');
    if (!existsSync(traefikDir)) {
      await mkdir(traefikDir, { recursive: true });
    }

    // Load existing services
    await this.loadServices();
    console.log('✓ Docker Service Manager initialized');
  }

  /**
   * Load services from plugins directory
   */
  async loadServices() {
    // Find plugins directory relative to backend/src/core
    // Go up: backend/src/core -> backend/src -> backend -> project root
    const projectRoot = join(__dirname, '..', '..', '..');
    const pluginsPath = join(projectRoot, 'backend', 'plugins');
    
    if (!existsSync(pluginsPath)) {
      // Try alternative path
      const altPath = join(projectRoot, 'plugins');
      if (!existsSync(altPath)) {
        return;
      }
      return await this.loadFromPath(altPath);
    }
    
    return await this.loadFromPath(pluginsPath);
  }

  /**
   * Load services from a specific path
   */
  async loadFromPath(pluginsPath) {

    const { readdir } = await import('fs/promises');
    const entries = await readdir(pluginsPath, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const serviceJsonPath = join(pluginsPath, entry.name, 'service.json');
        if (existsSync(serviceJsonPath)) {
          try {
            const content = await readFile(serviceJsonPath, 'utf-8');
            const service = JSON.parse(content);
            service.id = entry.name;
            this.services.set(entry.name, service);
          } catch (err) {
            console.warn(`Failed to load service ${entry.name}:`, err.message);
          }
        }
      }
    }
  }

  /**
   * Install a service (create and start Docker container)
   */
  async installService(name, options = {}) {
    const service = this.services.get(name);
    if (!service) {
      throw new Error(`Service ${name} not found`);
    }

    const containerName = `lcb-${name}`;
    const port = service.ports?.[0] || 3000;
    const publicPort = options.publicPort || this.getAvailablePort(name, port);

    // Check if container already exists
    try {
      const { stdout } = await execAsync(`docker ps -a --filter name=${containerName} --format "{{.Names}}"`);
      if (stdout.trim() === containerName) {
        // Container exists, check if running
        const { stdout: running } = await execAsync(`docker ps --filter name=${containerName} --format "{{.Names}}"`);
        if (running.trim() === containerName) {
          return {
            success: true,
            message: `Service ${name} is already running`,
            container: containerName,
            port: publicPort,
            url: service.url || `/${name}`
          };
        } else {
          // Start existing container
          await execAsync(`docker start ${containerName}`);
          return {
            success: true,
            message: `Service ${name} started`,
            container: containerName,
            port: publicPort,
            url: service.url || `/${name}`
          };
        }
      }
    } catch (err) {
      // Container doesn't exist, continue to create
    }

    try {
      // Create network if it doesn't exist
      try {
        await execAsync('docker network inspect lcb-network');
      } catch {
        await execAsync('docker network create lcb-network');
      }

      // Build docker run command as array to handle paths with spaces
      const dockerArgs = ['run', '-d', '--name', containerName];
      
      // Add network (for Traefik)
      dockerArgs.push('--network', 'lcb-network');
      
      // Add port mapping
      dockerArgs.push('-p', `${publicPort}:${port}`);
      
      // Add volumes
      if (service.volumes && service.volumes.length > 0) {
        for (const volume of service.volumes) {
          const volumePath = join(this.servicesPath, name, volume.replace(/^\//, ''));
          await mkdir(volumePath, { recursive: true });
          dockerArgs.push('-v', `${volumePath}:${volume}`);
        }
      }

      // Add restart policy
      dockerArgs.push('--restart', 'unless-stopped');

      // Add environment variables for apps that need them
      if (name === 'homepage') {
        // Allow all localhost variations and the container's own host
        dockerArgs.push('-e', 'HOMEPAGE_ALLOWED_HOSTS=localhost,localhost:3001,localhost:*,*:*,127.0.0.1,0.0.0.0');
      }
      // Add more app-specific env vars as needed
      if (name === 'appwrite') {
        // Appwrite standalone mode - use built-in MariaDB
        dockerArgs.push('-e', '_APP_ENV=production');
        dockerArgs.push('-e', '_APP_WORKER_PER_CORE=6');
        dockerArgs.push('-e', '_APP_STORAGE_LIMIT=30000000');
        dockerArgs.push('-e', '_APP_STORAGE_PREVIEW_LIMIT=20000000');
        // Don't set DB vars - let it use built-in MariaDB
      }
      if (name === 'calcom') {
        // Cal.com needs database and NEXTAUTH_SECRET
        dockerArgs.push('-e', 'NEXT_PUBLIC_WEBAPP_URL=http://localhost:3001/calcom');
        dockerArgs.push('-e', 'NEXT_PUBLIC_APP_URL=http://localhost:3001/calcom');
        dockerArgs.push('-e', 'NEXT_PUBLIC_LICENSE_CONSENT=agree');
        dockerArgs.push('-e', 'CALCOM_TELEMETRY_DISABLED=1');
        dockerArgs.push('-e', 'NEXTAUTH_SECRET=local-cloud-calcom-secret-change-in-production');
        dockerArgs.push('-e', 'NEXTAUTH_URL=http://localhost:3001/calcom');
        // Note: Cal.com requires external database setup
      }
      if (name === 'audiobookshelf') {
        dockerArgs.push('-e', 'AUDIOBOOKSHELF_PORT=80');
      }

      // Add labels for Traefik
      if (service.public && service.url) {
        dockerArgs.push('-l', 'traefik.enable=true');
        dockerArgs.push('-l', `traefik.http.routers.${name}.rule=PathPrefix(\`${service.url}\`)`);
        dockerArgs.push('-l', 'traefik.http.routers.' + name + '.entrypoints=web');
        dockerArgs.push('-l', `traefik.http.services.${name}.loadbalancer.server.port=${port}`);
      }

      // Add platform flag for ARM64 compatibility if needed
      if (name === 'libreddit') {
        // Libreddit doesn't have ARM64 image, use alternative or skip
        // For now, we'll try with platform specification
        dockerArgs.push('--platform', 'linux/amd64');
      }
      
      // Add image
      dockerArgs.push(service.docker);

      // Run container using spawn to properly handle paths with spaces
      await execDocker(dockerArgs);

      // Update Traefik config
      await this.updateTraefikConfig();

      return {
        success: true,
        message: `Service ${name} installed and started`,
        container: containerName,
        port: publicPort,
        url: service.url || `/${name}`
      };
    } catch (err) {
      throw new Error(`Failed to install service ${name}: ${err.message}`);
    }
  }

  /**
   * Get available port for service
   */
  getAvailablePort(name, defaultPort) {
    // Simple port allocation based on service name hash
    const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return 30000 + (hash % 1000);
  }

  /**
   * Update Traefik dynamic configuration
   */
  async updateTraefikConfig() {
    const config = {
      http: {
        routers: {},
        services: {}
      }
    };

    for (const [name, service] of this.services.entries()) {
      if (service.public && service.url) {
        const port = service.ports?.[0] || 3000;
        const containerName = `lcb-${name}`;
        
        config.http.routers[name] = {
          rule: `PathPrefix(\`${service.url}\`)`,
          entrypoints: ['web'],
          service: name,
          middlewares: [`${name}-strip`]
        };

        config.http.middlewares = config.http.middlewares || {};
        config.http.middlewares[`${name}-strip`] = {
          stripprefix: {
            prefixes: [service.url]
          }
        };

        config.http.services[name] = {
          loadBalancer: {
            servers: [{
              url: `http://${containerName}:${port}`
            }]
          }
        };
      }
    }

    const yamlContent = this.jsonToYaml(config);
    await writeFile(this.traefikConfigPath, yamlContent, 'utf-8');
  }

  /**
   * Convert JSON to YAML (simple version)
   */
  jsonToYaml(obj, indent = 0) {
    let yaml = '';
    const spaces = '  '.repeat(indent);

    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        yaml += `${spaces}${key}:\n`;
        yaml += this.jsonToYaml(value, indent + 1);
      } else if (Array.isArray(value)) {
        yaml += `${spaces}${key}:\n`;
        for (const item of value) {
          if (typeof item === 'object') {
            yaml += `${spaces}  -\n`;
            yaml += this.jsonToYaml(item, indent + 2);
          } else {
            yaml += `${spaces}  - ${item}\n`;
          }
        }
      } else {
        yaml += `${spaces}${key}: ${value}\n`;
      }
    }

    return yaml;
  }

  /**
   * Get all public services
   */
  getPublicServices() {
    const publicServices = [];
    for (const [name, service] of this.services.entries()) {
      if (service.public) {
        publicServices.push({
          name,
          id: service.id || name,
          url: service.url || `/${name}`,
          description: service.description || '',
          status: 'unknown' // Would check Docker status in real implementation
        });
      }
    }
    return publicServices;
  }

  /**
   * Get service status
   */
  async getServiceStatus(name) {
    const containerName = `lcb-${name}`;
    try {
      const { stdout } = await execAsync(`docker ps --filter name=${containerName} --format "{{.Status}}"`);
      if (stdout.trim()) {
        return 'running';
      }
      return 'stopped';
    } catch {
      return 'not-installed';
    }
  }
}

let dockerServiceManager = null;

export function getDockerServiceManager() {
  if (!dockerServiceManager) {
    dockerServiceManager = new DockerServiceManager();
  }
  return dockerServiceManager;
}

