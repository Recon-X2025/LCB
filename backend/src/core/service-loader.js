import { readdir, stat } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { readFile } from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Service Registry
 * Maps service ID to service instance
 */
const serviceRegistry = new Map();

// Only storage services are loaded in Internal V1. Messaging and arbitrary
// function-runner services remain deferred until separately reviewed.

/**
 * Load all services from the services directory
 */
export async function loadServices() {
  const servicesPath = join(__dirname, '../../services');
  
  try {
    const entries = await readdir(servicesPath, { withFileTypes: true });
    
    for (const entry of entries) {
      if (!entry.isDirectory() || !['file-storage', 'kv-store'].includes(entry.name)) {
        if (entry.isDirectory()) {
          console.info(`Skipping deferred service in Internal V1: ${entry.name}`);
        }
        continue;
      }
      if (entry.isDirectory()) {
        const servicePath = join(servicesPath, entry.name);
        const serviceJsonPath = join(servicePath, 'service.json');
        const serviceIndexPath = join(servicePath, 'index.js');
        
        try {
          // Check if service.json exists
          const serviceJsonStat = await stat(serviceJsonPath);
          const serviceIndexStat = await stat(serviceIndexPath);
          
          if (serviceJsonStat.isFile() && serviceIndexStat.isFile()) {
            // Load service metadata
            const serviceJsonContent = await readFile(serviceJsonPath, 'utf-8');
            const metadata = JSON.parse(serviceJsonContent);
            
            // Load service module
            const serviceModule = await import(`file://${serviceIndexPath}`);
            
            const service = {
              id: entry.name,
              metadata,
              path: servicePath,
              module: serviceModule,
              status: 'stopped',
              instance: null
            };
            
            serviceRegistry.set(entry.name, service);
            console.log(`✓ Loaded service: ${entry.name} (${metadata.name})`);
          }
        } catch (err) {
          console.warn(`⚠ Skipping ${entry.name}: ${err.message}`);
        }
      }
    }
    
    return serviceRegistry;
  } catch (err) {
    console.error('Error loading services:', err);
    return serviceRegistry;
  }
}

/**
 * Get service by ID
 */
export function getService(id) {
  return serviceRegistry.get(id);
}

/**
 * Get all services
 */
export function getAllServices() {
  return Array.from(serviceRegistry.values()).map(service => ({
    id: service.id,
    name: service.metadata.name,
    description: service.metadata.description,
    version: service.metadata.version,
    type: service.metadata.type,
    status: service.status
  }));
}

/**
 * Start a service
 */
export async function startService(id) {
  const service = serviceRegistry.get(id);
  
  if (!service) {
    throw new Error(`Service ${id} not found`);
  }
  
  if (service.status === 'running') {
    return { message: `Service ${id} is already running` };
  }
  
  try {
    if (service.module.start) {
      service.instance = await service.module.start();
      service.status = 'running';
      return { message: `Service ${id} started successfully`, status: 'running' };
    } else {
      throw new Error(`Service ${id} does not have a start function`);
    }
  } catch (err) {
    service.status = 'error';
    throw new Error(`Failed to start service ${id}: ${err.message}`);
  }
}

/**
 * Stop a service
 */
export async function stopService(id) {
  const service = serviceRegistry.get(id);
  
  if (!service) {
    throw new Error(`Service ${id} not found`);
  }
  
  if (service.status === 'stopped') {
    return { message: `Service ${id} is already stopped` };
  }
  
  try {
    if (service.module.stop) {
      await service.module.stop(service.instance);
      service.instance = null;
      service.status = 'stopped';
      return { message: `Service ${id} stopped successfully`, status: 'stopped' };
    } else {
      throw new Error(`Service ${id} does not have a stop function`);
    }
  } catch (err) {
    service.status = 'error';
    throw new Error(`Failed to stop service ${id}: ${err.message}`);
  }
}

/**
 * Register routes for all services
 */
export function registerServiceRoutes(fastify) {
  for (const [id, service] of serviceRegistry.entries()) {
    if (service.module.registerRoutes && typeof service.module.registerRoutes === 'function') {
      try {
        service.module.registerRoutes(fastify);
        console.log(`✓ Registered routes for service: ${id}`);
      } catch (err) {
        console.error(`✗ Failed to register routes for ${id}:`, err.message);
      }
    }
  }
}

