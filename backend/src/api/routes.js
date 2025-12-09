import { getAllServices, startService, stopService } from '../core/service-loader.js';
import { executeFunction, getAllFunctions, getFunctionLogs } from '../core/function-engine.js';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getClusterManager } from '../cluster/ClusterManager.js';
import { getPluginRegistry } from '../plugins/PluginRegistry.js';
import { getIdentityStore } from '../auth/IdentityStore.js';
import { authMiddleware, requirePermission, optionalAuth } from '../auth/AuthMiddleware.js';
import { ROLES } from '../auth/Roles.js';
import { getSystemMetrics } from '../monitoring/systemMetrics.js';
import { getServiceMetrics } from '../monitoring/serviceMetrics.js';
import { getClusterMetrics } from '../monitoring/clusterMetrics.js';
import { getMetricsRegistry } from '../monitoring/metricsRegistry.js';
import { getFunctionVersioning } from '../compute/FunctionVersioning.js';

/**
 * Register all API routes
 */
import { registerEdgeRoutes } from './edge-routes.js';

export async function registerRoutes(fastify, serviceRegistry, functionRuntime = null, triggerManager = null) {
  console.log('Registering API routes...');
  
  // Initialize tracing
  const { getTracing } = await import('../observability/Tracing.js');
  const tracing = getTracing();
  await tracing.initialize();

  // Add tracing middleware
  fastify.addHook('onRequest', async (request, reply) => {
    // Extract or generate trace ID
    const traceId = tracing.extractTraceId(request.headers) || tracing.generateTraceId();
    request.traceId = traceId;
    
    // Start trace
    tracing.startTrace(traceId);
    
    // Add trace ID to response headers
    reply.header('x-trace-id', traceId);
  });

  fastify.addHook('onResponse', async (request, reply) => {
    if (request.traceId) {
      // Add response span
      tracing.addSpan(request.traceId, 'http.request', {
        method: request.method,
        url: request.url,
        statusCode: reply.statusCode
      });
      tracing.endSpan(request.traceId, 'http.request');
      
      // End trace
      await tracing.endTrace(request.traceId, {
        statusCode: reply.statusCode,
        responseTime: reply.getResponseTime()
      });
    }
  });
  
  // Health check endpoint is registered early in index.js for fast startup detection
  // Skip registering it here to avoid duplicate route error

  // IMPORTANT: Register Docker app proxy routes BEFORE API routes to avoid conflicts
  // Proxy routes for public Docker apps
  try {
    const { getDockerServiceManager } = await import('../core/DockerServiceManager.js');
    const dockerServiceManager = getDockerServiceManager();
    await dockerServiceManager.initialize();
    
    // Helper function to get container port dynamically
    async function getContainerPort(containerName) {
      try {
        const { exec } = await import('child_process');
        const { promisify } = await import('util');
        const execAsync = promisify(exec);
        const { stdout } = await execAsync(`docker port ${containerName} 2>/dev/null || echo ""`);
        if (stdout.trim()) {
          const portMatch = stdout.match(/0\.0\.0\.0:(\d+)/);
          if (portMatch) {
            return portMatch[1];
          }
        }
      } catch (err) {
        // Container might not be running yet
      }
      return null;
    }
    
    const publicApps = dockerServiceManager.getPublicServices();
    
    // Register proxy routes for each public app
    for (const app of publicApps) {
      const appPath = app.url || `/${app.name}`;
      const containerName = `lcb-${app.name}`;
      
      // Register catch-all route for this app (must be before exact path, but skip dashboard)
      fastify.all(`${appPath}/*`, async (request, reply) => {
        // Skip if this is the root dashboard route
        if (request.url === '/' || request.url === '/dashboard' || request.url.startsWith('/dashboard')) {
          return; // Let static file handler deal with it
        }
        // Get container port dynamically
        const hostPort = await getContainerPort(containerName);
        if (!hostPort) {
          return reply.code(503).send({
            error: `Service ${app.name} is not available. Container may not be running.`
          });
        }
        
        // Extract path after appPath and preserve query string
        const urlPath = request.url.split('?')[0];
        const queryString = request.url.includes('?') ? '?' + request.url.split('?')[1] : '';
        let targetPath = urlPath.replace(appPath, '') || '/';
        
        // Special handling for PocketBase - it needs /_/ or /api/ prefix
        if (app.name === 'pocketbase' && targetPath === '/') {
          targetPath = '/_/';
        }
        
        const targetUrl = `http://localhost:${hostPort}${targetPath}${queryString}`;
        
        try {
          const fetch = (await import('node-fetch')).default;
          
          // Prepare headers (set host to container's expected host)
          const headers = { ...request.headers };
          // Set host to what the container expects (localhost with port)
          headers.host = `localhost:${hostPort}`;
          delete headers['content-length'];
          
          // Prepare body
          let body = undefined;
          if (request.method !== 'GET' && request.method !== 'HEAD' && request.body) {
            if (typeof request.body === 'string') {
              body = request.body;
            } else {
              body = JSON.stringify(request.body);
              headers['content-type'] = 'application/json';
            }
          }
          
          // Add timeout to prevent hanging
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 10000);
          
          const response = await fetch(targetUrl, {
            method: request.method,
            headers,
            body,
            signal: controller.signal
          });
          
          clearTimeout(timeoutId);
          
          // Copy response headers
          response.headers.forEach((value, key) => {
            if (key.toLowerCase() !== 'content-encoding' && key.toLowerCase() !== 'transfer-encoding') {
              reply.header(key, value);
            }
          });
          
          reply.code(response.status);
          
          // Handle different content types with proper MIME type detection
          const contentType = response.headers.get('content-type') || '';
          const urlPath = request.url.split('?')[0].toLowerCase();
          
          // Determine content type from file extension if header is wrong or missing
          let actualContentType = contentType;
          if (urlPath.endsWith('.css')) {
            actualContentType = 'text/css';
            reply.header('content-type', 'text/css');
          } else if (urlPath.endsWith('.js')) {
            actualContentType = 'application/javascript';
            reply.header('content-type', 'application/javascript');
          } else if (urlPath.match(/\.(png|jpg|jpeg|gif|svg|ico|webp)$/)) {
            if (!contentType || contentType.includes('application/json')) {
              actualContentType = urlPath.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
              reply.header('content-type', actualContentType);
            }
          } else if (urlPath.match(/\.(woff|woff2|ttf|eot)$/)) {
            if (!contentType || contentType.includes('application/json')) {
              actualContentType = 'font/woff2';
              reply.header('content-type', actualContentType);
            }
          }
          
          // Handle response based on actual content type
          if (actualContentType.includes('application/json') && !urlPath.endsWith('.css') && !urlPath.endsWith('.js') && !urlPath.match(/\.(png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|eot)$/)) {
            try {
              return await response.json();
            } catch {
              // If JSON parsing fails, return as text
              return await response.text();
            }
          } else if (actualContentType.includes('text/css') || actualContentType.includes('text/html') || actualContentType.includes('text/') || actualContentType.includes('application/javascript')) {
            return await response.text();
          } else {
            // For binary content (images, fonts, etc.), return as buffer
            return await response.buffer();
          }
        } catch (err) {
          // Better error handling
          if (err.name === 'AbortError' || err.message.includes('timeout')) {
            return reply.code(504).send({
              error: `Timeout connecting to ${app.name}. Container may still be starting.`,
              container: containerName,
              port: hostPort
            });
          }
          return reply.code(502).send({
            error: `Failed to proxy to ${app.name}: ${err.message}`,
            container: containerName,
            port: hostPort
          });
        }
      });
      
      // Also register exact path (without wildcard)
      fastify.all(appPath, async (request, reply) => {
        // Get container port dynamically
        const hostPort = await getContainerPort(containerName);
        if (!hostPort) {
          return reply.code(503).send({
            error: `Service ${app.name} is not available. Container may not be running.`
          });
        }
        
        const queryString = request.url.includes('?') ? '?' + request.url.split('?')[1] : '';
        let targetPath = '/';
        
        // Special handling for PocketBase - it needs /_/ prefix
        if (app.name === 'pocketbase') {
          targetPath = '/_/';
        }
        
        const targetUrl = `http://localhost:${hostPort}${targetPath}${queryString}`;
        
        try {
          const fetch = (await import('node-fetch')).default;
          
          // Prepare headers
          const headers = { ...request.headers };
          delete headers.host;
          delete headers['content-length'];
          
          // Prepare body
          let body = undefined;
          if (request.method !== 'GET' && request.method !== 'HEAD' && request.body) {
            if (typeof request.body === 'string') {
              body = request.body;
            } else {
              body = JSON.stringify(request.body);
              headers['content-type'] = 'application/json';
            }
          }
          
          // Add timeout to prevent hanging connections
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 10000);
          
          const response = await fetch(targetUrl, {
            method: request.method,
            headers,
            body,
            signal: controller.signal
          });
          
          clearTimeout(timeoutId);
          
          // Copy response headers
          response.headers.forEach((value, key) => {
            if (key.toLowerCase() !== 'content-encoding' && key.toLowerCase() !== 'transfer-encoding') {
              reply.header(key, value);
            }
          });
          
          reply.code(response.status);
          
          // Handle different content types
          const contentType = response.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            return await response.json();
          } else if (contentType.includes('text/html')) {
            // Return HTML as-is without base tag injection to avoid encoding issues
            // The apps should handle their own routing
            return await response.text();
          } else if (contentType.includes('text/') || contentType.includes('application/javascript')) {
            return await response.text();
          } else {
            return await response.buffer();
          }
        } catch (err) {
          // Better error handling
          if (err.name === 'AbortError') {
            return reply.code(504).send({
              error: `Timeout connecting to ${app.name}`
            });
          }
          return reply.code(502).send({
            error: `Failed to proxy to ${app.name}: ${err.message}`
          });
        }
      });
      
      console.log(`✓ Registered proxy route: ${appPath} -> ${containerName} (dynamic port)`);
    }
    
    // Register proxy routes for asset paths based on Referer header
    // This allows apps to load their assets even when using absolute paths
    const assetPrefixes = ['/api', '/_next', '/static', '/assets', '/css', '/js', '/images', '/fonts'];
    for (const prefix of assetPrefixes) {
      fastify.all(`${prefix}/*`, async (request, reply) => {
        // Check Referer to determine which app this asset belongs to
        const referer = request.headers.referer || request.headers.origin || '';
        
        for (const app of publicApps) {
          const appPath = app.url || `/${app.name}`;
          if (referer.includes(appPath) || referer.includes(`/${app.name}`)) {
            const containerName = `lcb-${app.name}`;
            const hostPort = await getContainerPort(containerName);
            if (hostPort) {
              const urlPath = request.url.split('?')[0];
              const queryString = request.url.includes('?') ? '?' + request.url.split('?')[1] : '';
              const targetUrl = `http://localhost:${hostPort}${urlPath}${queryString}`;
              
              try {
                const fetch = (await import('node-fetch')).default;
                const headers = { ...request.headers };
                delete headers.host;
                delete headers['content-length'];
                
                const response = await fetch(targetUrl, {
                  method: request.method,
                  headers,
                  body: request.method !== 'GET' && request.method !== 'HEAD' && request.body ? JSON.stringify(request.body) : undefined
                });
                
                response.headers.forEach((value, key) => {
                  if (key.toLowerCase() !== 'content-encoding' && key.toLowerCase() !== 'transfer-encoding') {
                    reply.header(key, value);
                  }
                });
                
                reply.code(response.status);
                const contentType = response.headers.get('content-type') || '';
                if (contentType.includes('application/json')) {
                  return await response.json();
                } else if (contentType.includes('text/') || contentType.includes('application/javascript')) {
                  return await response.text();
                } else {
                  return await response.buffer();
                }
              } catch (err) {
                // Continue to next app or 404
              }
            }
          }
        }
        
        // If no matching container found, return 404
        return reply.code(404).send({ error: 'Not found' });
      });
    }
  } catch (err) {
    console.warn('Failed to register Docker app proxy routes:', err.message);
  }
  
  // Import audit logger and TOTP manager
  let auditLogger = null;
  let getTOTPManager = null;
  try {
    const auditModule = await import('../audit/AuditLogger.js');
    auditLogger = auditModule.getAuditLogger();
    await auditLogger.initialize();
  } catch (err) {
    console.warn('Audit logger not available:', err.message);
    // Create a stub audit logger
    auditLogger = {
      log: async () => {},
      initialize: async () => {}
    };
  }
  
  try {
    const totpModule = await import('../auth/totp/TOTPManager.js');
    getTOTPManager = totpModule.getTOTPManager;
  } catch (err) {
    console.warn('TOTP manager not available:', err.message);
    getTOTPManager = () => null;
  }

  // Authentication endpoints (public)
  console.log('Registering /api/auth/login route...');
  fastify.post('/api/auth/login', async (request, reply) => {
    const { username, password, tenant = 'default', totpToken } = request.body;
    
    if (!username || !password) {
      return reply.code(400).send({
        error: 'username and password are required'
      });
    }
    
    try {
      const identityStore = getIdentityStore();
      if (!identityStore) {
        return reply.code(500).send({
          error: 'Identity store not initialized'
        });
      }
      const user = await identityStore.authenticate(username, password, tenant);
      
      // Audit log login attempt
      const ip = request.ip || request.headers['x-forwarded-for'] || 'unknown';
      const userAgent = request.headers['user-agent'] || 'unknown';
      try {
        await auditLogger.log({
          event: 'login',
          userId: user.id,
          username: user.username,
          ip,
          userAgent,
          success: true
        });
      } catch (auditErr) {
        console.error('Failed to log audit event:', auditErr);
      }

      // Check if TOTP is enabled
      const totpManager = getTOTPManager ? getTOTPManager() : null;
      if (user.totpEnabled) {
        if (!totpManager) {
          console.error('TOTP is enabled but TOTP manager is not initialized');
          return reply.code(500).send({
            error: '2FA is enabled but TOTP manager is not available'
          });
        }
        if (!totpToken) {
          return reply.code(200).send({
            success: false,
            requires2FA: true,
            message: '2FA token required'
          });
        }

        // Verify TOTP token
        const totpValid = await totpManager.verifyToken(user.id, totpToken);
        if (!totpValid) {
          await auditLogger.log({
            event: 'login',
            userId: user.id,
            username: user.username,
            ip,
            userAgent,
            success: false,
            error: 'Invalid 2FA token'
          });
          return reply.code(401).send({
            error: 'Invalid 2FA token'
          });
        }
      }

      const { sessionId, expiresAt } = identityStore.createSession(user);
      
      // Set cookie
      reply.setCookie('sessionId', sessionId, {
        httpOnly: true,
        secure: false, // Set to true in production with HTTPS
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
        path: '/'
      });
      
      return {
        success: true,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          tenant: user.tenant
        },
        expiresAt: new Date(expiresAt).toISOString()
      };
    } catch (err) {
      console.error('Login error:', err);
      const ip = request.ip || request.headers['x-forwarded-for'] || 'unknown';
      const userAgent = request.headers['user-agent'] || 'unknown';
      try {
        await auditLogger.log({
          event: 'login',
          username,
          ip,
          userAgent,
          success: false,
          error: err.message
        });
      } catch (auditErr) {
        console.error('Failed to log audit event:', auditErr);
      }
      
      // Return 500 for server errors, 401 for authentication errors
      const isAuthError = err.message.includes('Invalid') || err.message.includes('not found') || err.message.includes('required');
      const statusCode = isAuthError ? 401 : 500;
      return reply.code(statusCode).send({
        error: err.message || 'Internal server error'
      });
    }
  });
  
  fastify.post('/api/auth/logout', async (request, reply) => {
    const sessionId = request.cookies?.sessionId;
    
    if (sessionId) {
      const identityStore = getIdentityStore();
      const session = identityStore.getSession(sessionId);
      identityStore.deleteSession(sessionId);
      
      // Audit log logout
      if (session) {
        const ip = request.ip || request.headers['x-forwarded-for'] || 'unknown';
        const userAgent = request.headers['user-agent'] || 'unknown';
        await auditLogger.log({
          event: 'logout',
          userId: session.userId,
          username: session.username,
          ip,
          userAgent,
          success: true
        });
      }
    }
    
    reply.clearCookie('sessionId');
    return { success: true, message: 'Logged out' };
  });
  
  console.log('Registering /api/auth/me route...');
  fastify.get('/api/auth/me', { preHandler: [optionalAuth] }, async (request, reply) => {
    if (!request.user) {
      return reply.code(401).send({
        error: 'Not authenticated'
      });
    }
    
    return {
      user: request.user
    };
  });
  
  // User management (admin only)
  fastify.get('/api/auth/users', { 
    preHandler: [authMiddleware, requirePermission('users', 'get')] 
  }, async (request, reply) => {
    try {
      const identityStore = getIdentityStore();
      const users = identityStore.getAllUsers(request.user.tenant);
      return { users };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  fastify.post('/api/auth/users', {
    preHandler: [authMiddleware, requirePermission('users', 'create')]
  }, async (request, reply) => {
    const { username, password, role = ROLES.READONLY, tenant } = request.body;
    
    if (!username || !password) {
      return reply.code(400).send({
        error: 'username and password are required'
      });
    }
    
    try {
      const identityStore = getIdentityStore();
      const userTenant = tenant || request.user.tenant;
      const user = await identityStore.createUser({
        username,
        password,
        role,
        tenant: userTenant
      });
      
      return {
        success: true,
        user
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  fastify.delete('/api/auth/users/:userId', {
    preHandler: [authMiddleware, requirePermission('users', 'delete')]
  }, async (request, reply) => {
    const { userId } = request.params;
    
    try {
      const identityStore = getIdentityStore();
      await identityStore.deleteUser(userId);
      return { success: true };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get all services (requires auth)
  fastify.get('/api/services', { 
    preHandler: [authMiddleware, requirePermission('services', 'get')] 
  }, async (request, reply) => {
    const services = getAllServices();
    return {
      services,
      count: services.length
    };
  });
  
  // Start a service (requires auth)
  fastify.post('/api/services/start', {
    preHandler: [authMiddleware, requirePermission('services', 'start')]
  }, async (request, reply) => {
    const { serviceId, name } = request.body;
    
    // Support both serviceId and name for compatibility
    const serviceIdentifier = serviceId || name;
    
    if (!serviceIdentifier) {
      return reply.code(400).send({
        error: 'serviceId or name is required'
      });
    }
    
    try {
      const result = await startService(serviceIdentifier);
      return {
        success: true,
        ...result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Stop a service (requires auth)
  fastify.post('/api/services/stop', {
    preHandler: [authMiddleware, requirePermission('services', 'stop')]
  }, async (request, reply) => {
    const { serviceId } = request.body;
    
    if (!serviceId) {
      return reply.code(400).send({
        error: 'serviceId is required'
      });
    }
    
    try {
      const result = await stopService(serviceId);
      return {
        success: true,
        ...result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Install a Docker service (requires auth)
  fastify.post('/api/services/install', {
    preHandler: [authMiddleware, requirePermission('services', 'install')]
  }, async (request, reply) => {
    const { name, public: isPublic } = request.body;
    
    if (!name) {
      return reply.code(400).send({
        error: 'name is required'
      });
    }
    
    try {
      const { getDockerServiceManager } = await import('../core/DockerServiceManager.js');
      const dockerServiceManager = getDockerServiceManager();
      await dockerServiceManager.initialize();
      
      const result = await dockerServiceManager.installService(name, {
        public: isPublic !== false
      });
      
      return {
        success: true,
        ...result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get public apps (public endpoint)
  fastify.get('/api/public-apps', {
    preHandler: [optionalAuth]
  }, async (request, reply) => {
    try {
      const { getDockerServiceManager } = await import('../core/DockerServiceManager.js');
      const dockerServiceManager = getDockerServiceManager();
      await dockerServiceManager.initialize();
      
      const services = dockerServiceManager.getPublicServices();
      
      // Get status for each service
      const servicesWithStatus = await Promise.all(
        services.map(async (service) => {
          const status = await dockerServiceManager.getServiceStatus(service.name);
          return {
            ...service,
            status
          };
        })
      );
      
      return {
        apps: servicesWithStatus,
        count: servicesWithStatus.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get all functions (requires auth)
  fastify.get('/api/functions', {
    preHandler: [authMiddleware, requirePermission('functions', 'get')]
  }, async (request, reply) => {
    try {
      const functions = getAllFunctions();
      return {
        functions,
        count: functions.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Run a function (requires auth)
  fastify.post('/api/functions/run', {
    preHandler: [authMiddleware, requirePermission('functions', 'run')]
  }, async (request, reply) => {
    const { functionName, params = {} } = request.body;
    
    if (!functionName) {
      return reply.code(400).send({
        error: 'functionName is required'
      });
    }
    
    try {
      const result = await executeFunction(functionName, params);
      return {
        success: true,
        ...result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get function execution logs
  fastify.get('/api/functions/logs', async (request, reply) => {
    const { functionName, limit = 100 } = request.query;
    
    try {
      const logs = getFunctionLogs(functionName || null, parseInt(limit));
      return {
        logs,
        count: logs.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // General logs endpoint (for CLI)
  fastify.get('/api/logs', async (request, reply) => {
    const { limit = 100, serviceId } = request.query;
    
    try {
      // Get function logs
      const functionLogs = getFunctionLogs(null, parseInt(limit));
      
      // Format logs for CLI
      const logs = functionLogs.map(log => ({
        timestamp: log.timestamp || new Date().toISOString(),
        serviceId: log.functionName || serviceId || 'system',
        message: log.logs ? log.logs.map(l => l.message).join('\n') : log.message || JSON.stringify(log),
        level: log.error ? 'error' : 'info',
        type: log.error ? 'error' : 'info'
      }));
      
      // Filter by service if specified
      const filteredLogs = serviceId 
        ? logs.filter(log => log.serviceId === serviceId)
        : logs;
      
      return {
        logs: filteredLogs.slice(0, parseInt(limit)),
        count: filteredLogs.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get storage engine info and stats
  fastify.get('/api/storage/info', async (request, reply) => {
    try {
      const storageManager = getStorageManager();
      const info = storageManager.getEngineInfo();
      const stats = await storageManager.getStats();
      
      return {
        ...info,
        stats
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Switch storage engine (hot-swap)
  fastify.post('/api/storage/swap', async (request, reply) => {
    const { engine, options = {} } = request.body;
    
    if (!engine) {
      return reply.code(400).send({
        error: 'engine is required (local-kv or sqlite)'
      });
    }
    
    if (engine !== 'local-kv' && engine !== 'sqlite') {
      return reply.code(400).send({
        error: 'engine must be either "local-kv" or "sqlite"'
      });
    }
    
    try {
      const storageManager = getStorageManager();
      await storageManager.swapEngine(engine, options);
      
      const info = storageManager.getEngineInfo();
      const stats = await storageManager.getStats();
      
      return {
        success: true,
        message: `Swapped to ${engine} engine`,
        ...info,
        stats
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get storage keys (with optional prefix)
  fastify.get('/api/storage/keys', async (request, reply) => {
    const { prefix = '' } = request.query;
    
    try {
      const storageManager = getStorageManager();
      const keys = await storageManager.list(prefix);
      
      return {
        keys,
        count: keys.length,
        prefix
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get cluster status
  fastify.get('/api/cluster/status', async (request, reply) => {
    try {
      const clusterManager = getClusterManager();
      if (!clusterManager) {
        return {
          enabled: false,
          message: 'Cluster mode is not enabled'
        };
      }
      
      return clusterManager.getClusterStatus();
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Join cluster
  fastify.post('/api/cluster/join', async (request, reply) => {
    const { address } = request.body;
    
    if (!address) {
      return reply.code(400).send({
        error: 'address is required'
      });
    }
    
    try {
      const clusterManager = getClusterManager();
      if (!clusterManager) {
        return reply.code(400).send({
          error: 'Cluster mode is not enabled. Enable it in config.json first.'
        });
      }
      
      await clusterManager.joinCluster(address);
      return {
        success: true,
        message: `Joining cluster at ${address}`,
        status: clusterManager.getClusterStatus()
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Replication endpoints (internal use)
  fastify.post('/api/cluster/replicate/put', async (request, reply) => {
    try {
      const { key, value } = request.body;
      const storageManager = getStorageManager();
      await storageManager.put(key, value);
      return { success: true };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  fastify.get('/api/cluster/replicate/get', async (request, reply) => {
    try {
      const { key } = request.query;
      const storageManager = getStorageManager();
      const value = await storageManager.get(key);
      return { key, value };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  fastify.post('/api/cluster/replicate/delete', async (request, reply) => {
    try {
      const { key } = request.body;
      const storageManager = getStorageManager();
      await storageManager.delete(key);
      return { success: true };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get all plugins
  fastify.get('/api/plugins', async (request, reply) => {
    try {
      const pluginRegistry = getPluginRegistry();
      if (!pluginRegistry) {
        return { plugins: [], count: 0 };
      }
      
      const plugins = pluginRegistry.getAllPlugins();
      return {
        plugins,
        count: plugins.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get plugin by ID
  fastify.get('/api/plugins/:pluginId', async (request, reply) => {
    try {
      const { pluginId } = request.params;
      const pluginRegistry = getPluginRegistry();
      
      if (!pluginRegistry) {
        return reply.code(404).send({
          error: 'Plugin registry not initialized'
        });
      }
      
      const plugin = pluginRegistry.getPlugin(pluginId);
      if (!plugin) {
        return reply.code(404).send({
          error: 'Plugin not found'
        });
      }
      
      return {
        id: plugin.id,
        name: plugin.name,
        version: plugin.version,
        description: plugin.description,
        author: plugin.author,
        enabled: plugin.enabled,
        routes: plugin.routes,
        widgets: plugin.widgets,
        namespaces: plugin.namespaces,
        cronJobs: plugin.cronJobs
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Enable plugin
  fastify.post('/api/plugins/:pluginId/enable', async (request, reply) => {
    try {
      const { pluginId } = request.params;
      const pluginRegistry = getPluginRegistry();
      
      if (!pluginRegistry) {
        return reply.code(400).send({
          error: 'Plugin registry not initialized'
        });
      }
      
      const plugin = pluginRegistry.loader.getPlugin(pluginId);
      if (!plugin) {
        return reply.code(404).send({
          error: 'Plugin not found'
        });
      }
      
      await pluginRegistry.enablePlugin(plugin);
      return {
        success: true,
        message: `Plugin ${pluginId} enabled`
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Disable plugin
  fastify.post('/api/plugins/:pluginId/disable', async (request, reply) => {
    try {
      const { pluginId } = request.params;
      const pluginRegistry = getPluginRegistry();
      
      if (!pluginRegistry) {
        return reply.code(400).send({
          error: 'Plugin registry not initialized'
        });
      }
      
      await pluginRegistry.disablePlugin(pluginId);
      return {
        success: true,
        message: `Plugin ${pluginId} disabled`
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get plugin widgets
  fastify.get('/api/plugins/widgets', async (request, reply) => {
    try {
      const pluginRegistry = getPluginRegistry();
      if (!pluginRegistry) {
        return { widgets: [] };
      }
      
      const widgets = pluginRegistry.getWidgets();
      return { widgets };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get plugin namespaces
  fastify.get('/api/plugins/namespaces', async (request, reply) => {
    try {
      const pluginRegistry = getPluginRegistry();
      if (!pluginRegistry) {
        return { namespaces: [] };
      }
      
      const namespaces = pluginRegistry.getNamespaces();
      return { namespaces };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get plugin cron jobs
  fastify.get('/api/plugins/cron-jobs', async (request, reply) => {
    try {
      const pluginRegistry = getPluginRegistry();
      if (!pluginRegistry) {
        return { cronJobs: [] };
      }
      
      const cronJobs = pluginRegistry.getCronJobs();
      return { cronJobs };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Compute runtime endpoints
  if (functionRuntime && triggerManager) {
    // Create function
    fastify.post('/api/compute/functions', {
      preHandler: [authMiddleware, requirePermission('functions', 'create')]
    }, async (request, reply) => {
      const { id, language, code, triggers, resourceLimits, filesystemRestrictions, runtime, timeout, memory } = request.body;
      
      if (!id || !code) {
        return reply.code(400).send({
          error: 'id and code are required'
        });
      }
      
      try {
        const { author, changelog } = request.body;
        
        // Check if function already exists
        const { existsSync } = await import('fs');
        const { join } = await import('path');
        const configPath = join('./functions', id, 'config.json');
        const isUpdate = existsSync(configPath);
        
        const functionConfig = await functionRuntime.createFunction(id, {
          language: language || 'javascript',
          code,
          triggers: triggers || [],
          resourceLimits: resourceLimits || {},
          filesystemRestrictions: filesystemRestrictions || [],
          author: author || 'system',
          changelog: changelog || (isUpdate ? 'Function updated' : 'Function created'),
          runtime: runtime || null,
          timeout: timeout || null,
          memory: memory || null
        });
        
        // Register triggers
        if (triggers && triggers.length > 0) {
          for (const trigger of triggers) {
            switch (trigger.type) {
              case 'http':
                triggerManager.registerHTTPTrigger(id, trigger.path, trigger.method);
                break;
              case 'queue':
                triggerManager.registerQueueTrigger(id, trigger.queueName);
                break;
              case 'cron':
                triggerManager.registerCronTrigger(id, trigger.schedule);
                break;
              case 'kv-watch':
                triggerManager.registerKVWatchTrigger(id, trigger.keyPattern);
                break;
            }
          }
        }
        
        return {
          success: true,
          function: functionConfig
        };
      } catch (err) {
        return reply.code(500).send({
          error: err.message
        });
      }
    });
    
    // Execute function
    fastify.post('/api/compute/functions/:functionId/execute', {
      preHandler: [authMiddleware, requirePermission('functions', 'run')]
    }, async (request, reply) => {
      const { functionId } = request.params;
      const { params = {} } = request.body;
      
      // Create execution context with user/tenant info
      const context = {
        tenant: request.user?.tenant || 'default',
        userId: request.user?.id,
        username: request.user?.username,
        role: request.user?.role
      };
      
      try {
        const result = await functionRuntime.executeFunction(functionId, params, context);
        return result;
      } catch (err) {
        return reply.code(500).send({
          error: err.message
        });
      }
    });
    
    // Get all functions
    fastify.get('/api/compute/functions', {
      preHandler: [authMiddleware, requirePermission('functions', 'get')]
    }, async (request, reply) => {
      try {
        const { readdir, readFile } = await import('fs/promises');
        const { join } = await import('path');
        const functionsPath = './functions';
        
        const entries = await readdir(functionsPath, { withFileTypes: true });
        const functions = [];
        
        for (const entry of entries) {
          if (entry.isDirectory()) {
            const configPath = join(functionsPath, entry.name, 'config.json');
            try {
              const configContent = await readFile(configPath, 'utf-8');
              const config = JSON.parse(configContent);
              functions.push(config);
            } catch (err) {
              // Skip if config not found
            }
          }
        }
        
        return { functions };
      } catch (err) {
        return reply.code(500).send({
          error: err.message
        });
      }
    });
    
    // Get function by ID
    fastify.get('/api/compute/functions/:functionId', {
      preHandler: [authMiddleware, requirePermission('functions', 'get')]
    }, async (request, reply) => {
      const { functionId } = request.params;
      
      try {
        const { readFile } = await import('fs/promises');
        const { join } = await import('path');
        const configPath = join('./functions', functionId, 'config.json');
        
        const configContent = await readFile(configPath, 'utf-8');
        const config = JSON.parse(configContent);
        
        return { function: config };
      } catch (err) {
        return reply.code(404).send({
          error: 'Function not found'
        });
      }
    });
    
    // Get all triggers
    fastify.get('/api/compute/triggers', {
      preHandler: [authMiddleware, requirePermission('functions', 'get')]
    }, async (request, reply) => {
      try {
        const triggers = triggerManager.getAllTriggers();
        return { triggers };
      } catch (err) {
        return reply.code(500).send({
          error: err.message
        });
      }
    });
    
    // HTTP trigger endpoint (public, but can be protected)
    fastify.all('/api/compute/trigger/http/*', async (request, reply) => {
      const path = request.url.replace('/api/compute/trigger/http', '');
      const method = request.method;
      const body = request.body;
      
      // Get tenant from request (if authenticated) or use default
      const context = {
        tenant: request.user?.tenant || 'default',
        userId: request.user?.id,
        username: request.user?.username
      };
      
      try {
        const result = await triggerManager.handleHTTPRequest(path, method, body, context);
        
        if (!result) {
          return reply.code(404).send({
            error: 'No function registered for this path'
          });
        }
        
        return result;
      } catch (err) {
        return reply.code(500).send({
          error: err.message
        });
      }
    });

    // Function versioning endpoints
    // Get all versions for a function
    fastify.get('/api/functions/:functionId/versions', {
      preHandler: [authMiddleware, requirePermission('functions', 'get')]
    }, async (request, reply) => {
      const { functionId } = request.params;
      
      try {
        const versioning = getFunctionVersioning('./functions');
        const versions = await versioning.getVersions(functionId);
        const currentVersion = await versioning.getCurrentVersion(functionId);
        
        return {
          functionId,
          currentVersion,
          versions
        };
      } catch (err) {
        return reply.code(500).send({
          error: err.message
        });
      }
    });

    // Publish a version (make it current)
    fastify.post('/api/functions/:functionId/publishVersion', {
      preHandler: [authMiddleware, requirePermission('functions', 'update')]
    }, async (request, reply) => {
      const { functionId } = request.params;
      const { version } = request.body;
      
      if (!version) {
        return reply.code(400).send({
          error: 'version is required'
        });
      }
      
      try {
        const versioning = getFunctionVersioning('./functions');
        const publishedVersion = await versioning.publishVersion(functionId, version);
        
        return {
          success: true,
          version: publishedVersion
        };
      } catch (err) {
        return reply.code(500).send({
          error: err.message
        });
      }
    });

    // Rollback to a previous version
    fastify.post('/api/functions/:functionId/rollback/:version', {
      preHandler: [authMiddleware, requirePermission('functions', 'update')]
    }, async (request, reply) => {
      const { functionId, version } = request.params;
      const versionNum = parseInt(version);
      
      if (isNaN(versionNum)) {
        return reply.code(400).send({
          error: 'Invalid version number'
        });
      }
      
      try {
        const versioning = getFunctionVersioning('./functions');
        const rolledBackVersion = await versioning.rollbackVersion(functionId, versionNum);
        
        return {
          success: true,
          version: rolledBackVersion
        };
      } catch (err) {
        return reply.code(500).send({
          error: err.message
        });
      }
    });

    // Get diff between two versions
    fastify.get('/api/functions/:functionId/diff', {
      preHandler: [authMiddleware, requirePermission('functions', 'get')]
    }, async (request, reply) => {
      const { functionId } = request.params;
      const { from, to } = request.query;
      
      if (!from) {
        return reply.code(400).send({
          error: 'from version is required'
        });
      }
      
      try {
        const versioning = getFunctionVersioning('./functions');
        const fromVersion = parseInt(from);
        const toVersion = to ? parseInt(to) : null;
        
        if (isNaN(fromVersion)) {
          return reply.code(400).send({
            error: 'Invalid from version number'
          });
        }
        
        const diff = await versioning.getDiff(functionId, fromVersion, toVersion);
        return diff;
      } catch (err) {
        return reply.code(500).send({
          error: err.message
        });
      }
    });
  }
  
  // Monitoring endpoints
  // Get system metrics
  fastify.get('/api/monitoring/system', {
    preHandler: [authMiddleware, requirePermission('monitoring', 'get')]
  }, async (request, reply) => {
    try {
      const metrics = getSystemMetrics();
      return metrics;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get service metrics
  fastify.get('/api/monitoring/services', {
    preHandler: [authMiddleware, requirePermission('monitoring', 'get')]
  }, async (request, reply) => {
    try {
      const { serviceId } = request.query;
      const metrics = getServiceMetrics(serviceId || null);
      return metrics;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get cluster metrics
  fastify.get('/api/monitoring/cluster', {
    preHandler: [authMiddleware, requirePermission('monitoring', 'get')]
  }, async (request, reply) => {
    try {
      const metrics = getClusterMetrics();
      return metrics;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get all metrics
  fastify.get('/api/monitoring/all', {
    preHandler: [authMiddleware, requirePermission('monitoring', 'get')]
  }, async (request, reply) => {
    try {
      const system = getSystemMetrics();
      const services = getServiceMetrics();
      const cluster = getClusterMetrics();
      const registry = getMetricsRegistry();
      
      return {
        timestamp: Date.now(),
        system,
        services,
        cluster,
        summary: registry.getSummary()
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Container runtime endpoints (optional - only register if module exists)
  try {
    const containerModule = await import('../containerRuntime/containerManager.js');
    const containerManager = containerModule.getContainerManager();
  
    // Create container
  fastify.post('/api/containers/create', {
    preHandler: [authMiddleware, requirePermission('containers', 'create')]
  }, async (request, reply) => {
    try {
      const { name, image, command, env, workingDir, resourceLimits } = request.body;
      const tenant = request.user?.tenant || 'default';
      
      if (!name && !image && !command) {
        return reply.code(400).send({
          error: 'name, image, or command is required'
        });
      }
      
      const container = await containerManager.createContainer({
        name,
        image,
        command,
        env: env || {},
        workingDir,
        tenant,
        resourceLimits: resourceLimits || {}
      });
      
      return {
        success: true,
        container
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Start container
  fastify.post('/api/containers/start', {
    preHandler: [authMiddleware, requirePermission('containers', 'start')]
  }, async (request, reply) => {
    try {
      const { id } = request.body;
      const tenant = request.user?.tenant || 'default';
      
      if (!id) {
        return reply.code(400).send({
          error: 'id is required'
        });
      }
      
      const container = await containerManager.startContainer(id, tenant);
      
      return {
        success: true,
        container
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Stop container
  fastify.post('/api/containers/stop', {
    preHandler: [authMiddleware, requirePermission('containers', 'stop')]
  }, async (request, reply) => {
    try {
      const { id, timeout } = request.body;
      const tenant = request.user?.tenant || 'default';
      
      if (!id) {
        return reply.code(400).send({
          error: 'id is required'
        });
      }
      
      const result = await containerManager.stopContainer(id, tenant, timeout || 5000);
      
      return {
        success: true,
        ...result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Restart container
  fastify.post('/api/containers/restart', {
    preHandler: [authMiddleware, requirePermission('containers', 'start')]
  }, async (request, reply) => {
    try {
      const { id } = request.body;
      const tenant = request.user?.tenant || 'default';
      
      if (!id) {
        return reply.code(400).send({
          error: 'id is required'
        });
      }
      
      const container = await containerManager.restartContainer(id, tenant);
      
      return {
        success: true,
        container
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // List containers
  fastify.get('/api/containers', {
    preHandler: [authMiddleware, requirePermission('containers', 'get')]
  }, async (request, reply) => {
    try {
      const tenant = request.user?.tenant || 'default';
      const containers = await containerManager.listContainers(tenant);
      
      return {
        containers,
        count: containers.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get container by ID
  fastify.get('/api/containers/:id', {
    preHandler: [authMiddleware, requirePermission('containers', 'get')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const tenant = request.user?.tenant || 'default';
      
      const container = await containerManager.getContainer(id, tenant);
      
      if (!container) {
        return reply.code(404).send({
          error: `Container ${id} not found`
        });
      }
      
      return {
        container
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Delete container
  fastify.delete('/api/containers/:id', {
    preHandler: [authMiddleware, requirePermission('containers', 'delete')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const tenant = request.user?.tenant || 'default';
      
      const deleted = await containerManager.deleteContainer(id, tenant);
      
      if (!deleted) {
        return reply.code(404).send({
          error: `Container ${id} not found`
        });
      }
      
      return {
        success: true,
        message: `Container ${id} deleted successfully`
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get container logs
  fastify.get('/api/containers/:id/logs', {
    preHandler: [authMiddleware, requirePermission('containers', 'get')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const { limit = 1000 } = request.query;
      const tenant = request.user?.tenant || 'default';
      
      const logs = await containerManager.getContainerLogs(id, tenant, parseInt(limit));
      
      return {
        containerId: id,
        logs,
        count: logs.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get container stats
  fastify.get('/api/containers/:id/stats', {
    preHandler: [authMiddleware, requirePermission('containers', 'get')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const tenant = request.user?.tenant || 'default';
      
      const stats = await containerManager.getContainerStats(id, tenant);
      
      if (!stats) {
        return reply.code(404).send({
          error: `Container ${id} not found`
        });
      }
      
      return {
        stats
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  } catch (err) {
    console.warn('Container runtime endpoints not available:', err.message);
  }
  
  // Package manager endpoints (optional)
  try {
    const packageModule = await import('../packages/packageInstaller.js');
    const packageRegistryModule = await import('../packages/packageRegistry.js');
    const packageInstaller = packageModule.getPackageInstaller();
    const packageRegistry = packageRegistryModule.getPackageRegistry();
  
  // List packages
  fastify.get('/api/packages', {
    preHandler: [optionalAuth]
  }, async (request, reply) => {
    try {
      if (!packageRegistry) {
        return reply.code(503).send({
          packages: [],
          count: 0,
          error: 'Package registry not available'
        });
      }
      const tenant = request.user?.tenant || 'default';
      const packages = await packageRegistry.list(tenant);
      
      return {
        packages: packages || [],
        count: packages ? packages.length : 0
      };
    } catch (err) {
      console.error('Error listing packages:', err);
      return reply.code(500).send({
        packages: [],
        count: 0,
        error: err.message || 'Failed to list packages'
      });
    }
  });
  
  // Get package by name
  fastify.get('/api/packages/:name', {
    preHandler: [authMiddleware, requirePermission('packages', 'get')]
  }, async (request, reply) => {
    try {
      const { name } = request.params;
      const tenant = request.user?.tenant || 'default';
      
      const pkg = await packageRegistry.get(name, tenant);
      
      if (!pkg) {
        return reply.code(404).send({
          error: `Package ${name} not found`
        });
      }
      
      return {
        package: pkg
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Install package
  fastify.post('/api/packages/install', {
    preHandler: [authMiddleware, requirePermission('packages', 'install')]
  }, async (request, reply) => {
    try {
      const { path } = request.body;
      const tenant = request.user?.tenant || 'default';
      
      if (!path) {
        return reply.code(400).send({
          error: 'path is required'
        });
      }
      
      const installedPackage = await packageInstaller.install(path, tenant);
      
      return {
        success: true,
        package: installedPackage
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Remove package
  fastify.post('/api/packages/remove', {
    preHandler: [authMiddleware, requirePermission('packages', 'remove')]
  }, async (request, reply) => {
    try {
      if (!packageRegistry) {
        return reply.code(503).send({
          error: 'Package registry not available'
        });
      }
      const { name } = request.body;
      const tenant = request.user?.tenant || 'default';
      
      if (!name) {
        return reply.code(400).send({
          error: 'name is required'
        });
      }
      
      const removed = await packageInstaller.remove(name, tenant);
      
      if (!removed) {
        return reply.code(404).send({
          error: `Package ${name} not found`
        });
      }
      
      return {
        success: true,
        message: `Package ${name} removed successfully`
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Enable package
  fastify.post('/api/packages/:name/enable', {
    preHandler: [authMiddleware, requirePermission('packages', 'update')]
  }, async (request, reply) => {
    try {
      if (!packageRegistry) {
        return reply.code(503).send({
          error: 'Package registry not available'
        });
      }
      const { name } = request.params;
      const tenant = request.user?.tenant || 'default';
      
      const pkg = await packageInstaller.enable(name, tenant);
      
      return {
        success: true,
        package: pkg
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Disable package
  fastify.post('/api/packages/:name/disable', {
    preHandler: [authMiddleware, requirePermission('packages', 'update')]
  }, async (request, reply) => {
    try {
      if (!packageRegistry) {
        return reply.code(503).send({
          error: 'Package registry not available'
        });
      }
      const { name } = request.params;
      const tenant = request.user?.tenant || 'default';
      
      const pkg = await packageInstaller.disable(name, tenant);
      
      return {
        success: true,
        package: pkg
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  } catch (err) {
    console.warn('Package manager endpoints not available:', err.message);
  }
  
  // Billing endpoints (optional)
  try {
    const billingModule = await import('../billing/billingAggregator.js');
    const billingStoreModule = await import('../billing/billingStore.js');
    const billingAggregator = billingModule.getBillingAggregator();
    const billingStore = billingStoreModule.getBillingStore();
  
  // Get billing summary
  fastify.get('/api/billing/summary', {
    preHandler: [authMiddleware, requirePermission('billing', 'get')]
  }, async (request, reply) => {
    try {
      const tenant = request.user?.tenant || 'default';
      const { startDate, endDate } = request.query;
      
      const summary = await billingAggregator.getUsageSummary(
        tenant,
        startDate || null,
        endDate || null
      );
      
      return {
        summary
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get usage data
  fastify.get('/api/billing/usage', {
    preHandler: [authMiddleware, requirePermission('billing', 'get')]
  }, async (request, reply) => {
    try {
      const tenant = request.user?.tenant || 'default';
      const { startDate, endDate, limit = 1000 } = request.query;
      
      const usage = await billingStore.getRawUsage(
        tenant,
        startDate || null,
        endDate || null,
        parseInt(limit)
      );
      
      return {
        usage,
        count: usage.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get tenant usage (admin only)
  fastify.get('/api/billing/tenant/:id', {
    preHandler: [authMiddleware, requirePermission('billing', 'get')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const { startDate, endDate } = request.query;
      
      // Only admins can view other tenants' usage
      const userTenant = request.user?.tenant || 'default';
      if (id !== userTenant && request.user?.role !== 'admin') {
        return reply.code(403).send({
          error: 'Access denied'
        });
      }
      
      const tenantUsage = await billingAggregator.getTenantUsage(
        id,
        startDate || null,
        endDate || null
      );
      
      return {
        tenantUsage
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Export usage as CSV
  fastify.get('/api/billing/export', {
    preHandler: [authMiddleware, requirePermission('billing', 'get')]
  }, async (request, reply) => {
    try {
      const tenant = request.user?.tenant || 'default';
      const { startDate, endDate } = request.query;
      
      // Only admins can export all tenants
      const exportTenant = request.user?.role === 'admin' ? null : tenant;
      
      const usageData = await billingStore.getUsageForExport(
        exportTenant,
        startDate || null,
        endDate || null
      );
      
      // Convert to CSV
      const headers = [
        'Tenant',
        'Period',
        'Timestamp',
        'Compute (ms)',
        'Compute Executions',
        'Storage (bytes)',
        'Storage Operations',
        'Queue Operations',
        'Queue Messages',
        'Container Hours',
        'Events',
        'Plugin (ms)',
        'Plugin Calls'
      ];
      
      const csvRows = [
        headers.join(','),
        ...usageData.map(row => [
          row.tenant,
          row.period,
          row.timestamp,
          row.computeMs,
          row.computeExecutions,
          row.storageBytes,
          row.storageOps,
          row.queueOps,
          row.queueMessages,
          row.containerHours,
          row.events,
          row.pluginMs,
          row.pluginCalls
        ].join(','))
      ];
      
      const csv = csvRows.join('\n');
      
      reply
        .header('Content-Type', 'text/csv')
        .header('Content-Disposition', `attachment; filename="billing-export-${Date.now()}.csv"`)
        .send(csv);
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  } catch (err) {
    console.warn('Billing endpoints not available:', err.message);
  }
  
  // Automation endpoints (optional)
  try {
    const automationModule = await import('../automation/automationScripts.js');
    const automationEngineModule = await import('../automation/automationEngine.js');
    const automationSchedulerModule = await import('../automation/automationScheduler.js');
    const automationScripts = automationModule.getAutomationScripts();
    const automationEngine = automationEngineModule.getAutomationEngine();
    const automationScheduler = automationSchedulerModule.getAutomationScheduler();
  
  // List automations
  fastify.get('/api/automations', {
    preHandler: [authMiddleware, requirePermission('automations', 'get')]
  }, async (request, reply) => {
    try {
      const tenant = request.user?.tenant || 'default';
      const scripts = await automationScripts.listScripts(tenant);
      
      return {
        automations: scripts,
        count: scripts.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get automation by ID
  fastify.get('/api/automations/:id', {
    preHandler: [authMiddleware, requirePermission('automations', 'get')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const script = await automationScripts.getScript(id);
      
      if (!script) {
        return reply.code(404).send({
          error: `Automation ${id} not found`
        });
      }
      
      return {
        automation: script
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Create automation
  fastify.post('/api/automations/create', {
    preHandler: [authMiddleware, requirePermission('automations', 'create')]
  }, async (request, reply) => {
    try {
      const { id, name, description, code, schedule, enabled } = request.body;
      const tenant = request.user?.tenant || 'default';
      
      if (!id || !name || !code) {
        return reply.code(400).send({
          error: 'id, name, and code are required'
        });
      }
      
      const script = await automationScripts.createScript({
        id,
        name,
        description,
        code,
        schedule,
        enabled: enabled || false,
        tenant
      });
      
      // Schedule if enabled and has schedule
      if (script.enabled && script.schedule) {
        await automationScheduler.scheduleScript(script.id, script.schedule);
      }
      
      return {
        success: true,
        automation: script
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Update automation
  fastify.put('/api/automations/:id', {
    preHandler: [authMiddleware, requirePermission('automations', 'update')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const { name, description, code, schedule, enabled } = request.body;
      
      const updates = {};
      if (name !== undefined) updates.name = name;
      if (description !== undefined) updates.description = description;
      if (code !== undefined) updates.code = code;
      if (schedule !== undefined) updates.schedule = schedule;
      if (enabled !== undefined) updates.enabled = enabled;
      
      const script = await automationScripts.updateScript(id, updates);
      
      // Reschedule if schedule changed or enabled status changed
      if (updates.schedule !== undefined || updates.enabled !== undefined) {
        if (script.enabled && script.schedule) {
          await automationScheduler.rescheduleScript(script.id, script.schedule);
        } else {
          automationScheduler.unscheduleScript(script.id);
        }
      }
      
      return {
        success: true,
        automation: script
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Run automation
  fastify.post('/api/automations/:id/run', {
    preHandler: [authMiddleware, requirePermission('automations', 'run')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const { params = {} } = request.body;
      
      const result = await automationEngine.executeScript(id, params);
      
      return {
        success: true,
        result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message,
        success: false
      });
    }
  });
  
  // Enable automation
  fastify.post('/api/automations/:id/enable', {
    preHandler: [authMiddleware, requirePermission('automations', 'update')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const script = await automationScripts.enableScript(id);
      
      // Schedule if has schedule
      if (script.schedule) {
        await automationScheduler.scheduleScript(script.id, script.schedule);
      }
      
      return {
        success: true,
        automation: script
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Disable automation
  fastify.post('/api/automations/:id/disable', {
    preHandler: [authMiddleware, requirePermission('automations', 'update')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const script = await automationScripts.disableScript(id);
      
      // Unschedule
      automationScheduler.unscheduleScript(id);
      
      return {
        success: true,
        automation: script
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Delete automation
  fastify.delete('/api/automations/:id', {
    preHandler: [authMiddleware, requirePermission('automations', 'delete')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      
      // Unschedule first
      automationScheduler.unscheduleScript(id);
      
      const deleted = await automationScripts.deleteScript(id);
      
      if (!deleted) {
        return reply.code(404).send({
          error: `Automation ${id} not found`
        });
      }
      
      return {
        success: true,
        message: `Automation ${id} deleted successfully`
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  } catch (err) {
    console.warn('Automation endpoints not available:', err.message);
  }
  
  // Snapshot endpoints
  try {
    const { getSnapshotManager } = await import('../sync/snapshotManager.js');
    const { getSnapshotCompressor } = await import('../sync/snapshotCompressor.js');
    const { getSnapshotRestorer } = await import('../sync/snapshotRestorer.js');
    const { readFile, writeFile, rm } = await import('fs/promises');
    const { createReadStream } = await import('fs');
    const { join } = await import('path');
    
    const snapshotManager = getSnapshotManager();
    const snapshotCompressor = getSnapshotCompressor();
    const snapshotRestorer = getSnapshotRestorer();
  
  // List snapshots
  fastify.get('/api/sync/snapshots', {
    preHandler: [authMiddleware, requirePermission('snapshots', 'get')]
  }, async (request, reply) => {
    try {
      const tenant = request.user?.tenant || 'default';
      const snapshots = await snapshotManager.listSnapshots(tenant);
      
      return {
        snapshots,
        count: snapshots.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Get snapshot metadata
  fastify.get('/api/sync/snapshots/:id', {
    preHandler: [authMiddleware, requirePermission('snapshots', 'get')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const metadata = await snapshotManager.getSnapshotMetadata(id);
      
      if (!metadata) {
        return reply.code(404).send({
          error: `Snapshot ${id} not found`
        });
      }
      
      return {
        snapshot: metadata
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Create snapshot
  fastify.post('/api/sync/snapshots/create', {
    preHandler: [authMiddleware, requirePermission('snapshots', 'create')]
  }, async (request, reply) => {
    try {
      const { name, description, includes } = request.body;
      const tenant = request.user?.tenant || 'default';
      
      const snapshot = await snapshotCompressor.createSnapshot({
        name,
        description,
        includes,
        tenant
      });
      
      return {
        success: true,
        snapshot
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Download snapshot
  fastify.get('/api/sync/snapshots/:id/download', {
    preHandler: [authMiddleware, requirePermission('snapshots', 'get')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const metadata = await snapshotManager.getSnapshotMetadata(id);
      
      if (!metadata) {
        return reply.code(404).send({
          error: `Snapshot ${id} not found`
        });
      }
      
      const snapshotFile = join(snapshotManager.snapshotsPath, `${id}.lcbox`);
      const { existsSync } = await import('fs');
      
      if (!existsSync(snapshotFile)) {
        return reply.code(404).send({
          error: `Snapshot file not found`
        });
      }
      
      const snapshotData = await readFile(snapshotFile);
      
      reply
        .header('Content-Type', 'application/octet-stream')
        .header('Content-Disposition', `attachment; filename="${metadata.name || id}.lcbox"`)
        .send(snapshotData);
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Restore snapshot
  fastify.post('/api/sync/snapshots/restore', {
    preHandler: [authMiddleware, requirePermission('snapshots', 'restore')]
  }, async (request, reply) => {
    try {
      const { snapshotId, options = {} } = request.body;
      const tenant = request.user?.tenant || 'default';
      
      if (!snapshotId) {
        return reply.code(400).send({
          error: 'snapshotId is required'
        });
      }
      
      const result = await snapshotRestorer.restoreFromSnapshot(snapshotId, {
        tenant,
        ...options
      });
      
      return {
        success: true,
        result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Upload and restore snapshot
  fastify.post('/api/sync/snapshots/upload', {
    preHandler: [authMiddleware, requirePermission('snapshots', 'restore')]
  }, async (request, reply) => {
    try {
      const { file } = request.body; // File data (base64 or buffer)
      const tenant = request.user?.tenant || 'default';
      
      if (!file) {
        return reply.code(400).send({
          error: 'file is required'
        });
      }
      
      // Save uploaded file temporarily
      const tempFile = join(snapshotManager.snapshotsPath, `temp-upload-${Date.now()}.lcbox`);
      await writeFile(tempFile, Buffer.from(file, 'base64'));
      
      // Load and restore
      const snapshot = await snapshotRestorer.loadSnapshot(tempFile);
      const result = await snapshotRestorer.restoreSnapshot(snapshot, { tenant });
      
      // Cleanup temp file
      await rm(tempFile, { force: true });
      
      return {
        success: true,
        result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  
  // Delete snapshot
  fastify.delete('/api/sync/snapshots/:id', {
    preHandler: [authMiddleware, requirePermission('snapshots', 'delete')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      
      const deleted = await snapshotManager.deleteSnapshot(id);
      
      if (!deleted) {
        return reply.code(404).send({
          error: `Snapshot ${id} not found`
        });
      }
      
      return {
        success: true,
        message: `Snapshot ${id} deleted successfully`
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  } catch (err) {
    console.warn('Sync snapshot endpoints not available:', err.message);
  }
  
  // Compliance and Policy endpoints
  console.log('Registering compliance and policy routes...');

  try {
    const { getPolicyEngine } = await import('../compliance/PolicyEngine.js');
    const { getComplianceProfiles } = await import('../compliance/ComplianceProfiles.js');
    const { getRetentionJob } = await import('../compliance/RetentionJob.js');
    const { getComplianceReport } = await import('../compliance/ComplianceReport.js');

  const policyEngine = getPolicyEngine();
  const profiles = getComplianceProfiles();
  const retentionJob = getRetentionJob();
  const complianceReport = getComplianceReport();
  
  // Initialize compliance modules
  await policyEngine.initialize();
  await retentionJob.initialize();
  await complianceReport.initialize();

  // Get current compliance profile
  fastify.get('/api/compliance/profile', {
    preHandler: [authMiddleware, requirePermission('compliance', 'get')]
  }, async (request, reply) => {
    try {
      const currentProfile = policyEngine.getCurrentProfile();
      const effectiveRules = policyEngine.getEffectiveRules();
      const profileSummary = profiles.getProfileSummary(currentProfile);

      return {
        currentProfile,
        profile: profileSummary,
        effectiveRules: effectiveRules.rules
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // List all compliance profiles
  fastify.get('/api/compliance/profiles', {
    preHandler: [authMiddleware, requirePermission('compliance', 'get')]
  }, async (request, reply) => {
    try {
      const allProfiles = profiles.getAllProfiles();
      return {
        profiles: allProfiles
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Switch compliance profile
  fastify.post('/api/compliance/profile/switch', {
    preHandler: [authMiddleware, requirePermission('compliance', 'update')]
  }, async (request, reply) => {
    try {
      const { profileName } = request.body;

      if (!profileName) {
        return reply.code(400).send({
          error: 'profileName is required'
        });
      }

      await policyEngine.loadProfileRules(profileName);
      const effectiveRules = policyEngine.getEffectiveRules();

      // Audit log
      try {
        await auditLogger.log({
          event: 'compliance-profile-switch',
          userId: request.user.id,
          username: request.user.username,
          metadata: {
            oldProfile: policyEngine.getCurrentProfile(),
            newProfile: profileName
          },
          success: true
        });
      } catch (auditErr) {
        console.error('Failed to log audit event:', auditErr);
      }

      return {
        success: true,
        profile: profileName,
        effectiveRules: effectiveRules.rules
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Preview effective rules
  fastify.get('/api/compliance/rules/preview', {
    preHandler: [authMiddleware, requirePermission('compliance', 'get')]
  }, async (request, reply) => {
    try {
      const { profileName } = request.query;
      
      if (profileName) {
        // Preview rules for a specific profile
        const profile = profiles.getProfile(profileName);
        if (!profile) {
          return reply.code(404).send({
            error: `Profile '${profileName}' not found`
          });
        }
        return {
          profile: profileName,
          rules: profile.rules || []
        };
      } else {
        // Preview current effective rules
        const effectiveRules = policyEngine.getEffectiveRules();
        return {
          profile: effectiveRules.profile,
          rules: effectiveRules.rules
        };
      }
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Run retention job (dry-run)
  fastify.post('/api/compliance/retention/dry-run', {
    preHandler: [authMiddleware, requirePermission('compliance', 'execute')]
  }, async (request, reply) => {
    try {
      const { resourceType } = request.body;
      const results = await retentionJob.runDryRun(resourceType);

      return {
        success: true,
        results
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Execute retention job
  fastify.post('/api/compliance/retention/execute', {
    preHandler: [authMiddleware, requirePermission('compliance', 'execute')]
  }, async (request, reply) => {
    try {
      const { resourceType } = request.body;
      const results = await retentionJob.execute(resourceType);

      // Audit log
      try {
        await auditLogger.log({
          event: 'retention-job-execute',
          userId: request.user.id,
          username: request.user.username,
          metadata: {
            resourceType: resourceType || 'all',
            itemsPurged: results.purgedItems.length,
            errors: results.errors.length
          },
          success: results.errors.length === 0
        });
      } catch (auditErr) {
        console.error('Failed to log audit event:', auditErr);
      }

      return {
        success: true,
        results
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Generate compliance report (JSON)
  fastify.get('/api/compliance/report', {
    preHandler: [authMiddleware, requirePermission('compliance', 'get')]
  }, async (request, reply) => {
    try {
      const { format } = request.query;

      if (format === 'pdf' || format === 'html') {
        const html = await complianceReport.generatePDF();
        reply.type('text/html');
        return html;
      } else {
        const jsonReport = await complianceReport.generateJSON();
        return jsonReport;
      }
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Check compliance for a resource
  fastify.post('/api/compliance/check', {
    preHandler: [authMiddleware, requirePermission('compliance', 'get')]
  }, async (request, reply) => {
    try {
      const { resourceType, context } = request.body;

      if (!resourceType) {
        return reply.code(400).send({
          error: 'resourceType is required'
        });
      }

      const compliance = await policyEngine.checkCompliance(resourceType, {
        ...context,
        userId: request.user.id,
        userRole: request.user.role
      });

      return {
        compliance
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  } catch (err) {
    console.warn('Compliance endpoints not available:', err.message);
  }

  // Storage tier and snapshot endpoints
  console.log('Registering storage tier and snapshot routes...');

  try {
    const { getSnapshotManager: getStorageSnapshotManager } = await import('../core/storage/SnapshotManager.js');
    const storageSnapshotManager = getStorageSnapshotManager();
    await storageSnapshotManager.initialize();

  // Get storage tier usage
  fastify.get('/api/storage/tiers', {
    preHandler: [authMiddleware, requirePermission('storage', 'get')]
  }, async (request, reply) => {
    try {
      const storageManager = getStorageManager();
      const tierUsage = storageManager.getTierUsage();
      
      return {
        tiers: tierUsage,
        total: {
          keys: Object.values(tierUsage).reduce((sum, tier) => sum + tier.keys, 0),
          size: Object.values(tierUsage).reduce((sum, tier) => sum + tier.size, 0)
        }
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Set tier for a key
  fastify.post('/api/storage/tiers/set', {
    preHandler: [authMiddleware, requirePermission('storage', 'update')]
  }, async (request, reply) => {
    try {
      const { key, tier } = request.body;
      
      if (!key || !tier) {
        return reply.code(400).send({
          error: 'key and tier are required'
        });
      }

      const storageManager = getStorageManager();
      await storageManager.setTier(key, tier);
      
      return {
        success: true,
        key,
        tier
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Snapshot endpoints
  // Create snapshot
  fastify.post('/api/storage/snapshots/create', {
    preHandler: [authMiddleware, requirePermission('storage', 'create')]
  }, async (request, reply) => {
    try {
      const { namespace, name, description } = request.body;
      
      if (!namespace) {
        return reply.code(400).send({
          error: 'namespace is required'
        });
      }

      const snapshot = await storageSnapshotManager.createSnapshot(namespace, {
        name,
        description
      });
      
      return {
        success: true,
        snapshot
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // List snapshots
  fastify.get('/api/storage/snapshots', {
    preHandler: [authMiddleware, requirePermission('storage', 'get')]
  }, async (request, reply) => {
    try {
      const { namespace } = request.query;
      const snapshots = await storageSnapshotManager.listSnapshots(namespace || null);
      
      return {
        snapshots,
        count: snapshots.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get snapshot
  fastify.get('/api/storage/snapshots/:id', {
    preHandler: [authMiddleware, requirePermission('storage', 'get')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const snapshot = await storageSnapshotManager.getSnapshot(id);
      
      if (!snapshot) {
        return reply.code(404).send({
          error: `Snapshot ${id} not found`
        });
      }
      
      return {
        snapshot
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Restore snapshot
  fastify.post('/api/storage/snapshots/:id/restore', {
    preHandler: [authMiddleware, requirePermission('storage', 'update')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const { namespace, overwrite } = request.body;
      
      const result = await storageSnapshotManager.restoreSnapshot(id, {
        namespace,
        overwrite: overwrite || false
      });
      
      return {
        success: true,
        result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Delete snapshot
  fastify.delete('/api/storage/snapshots/:id', {
    preHandler: [authMiddleware, requirePermission('storage', 'delete')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const result = await storageSnapshotManager.deleteSnapshot(id);
      
      return {
        success: true,
        message: result.message
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });
  } catch (err) {
    console.warn('Storage snapshot endpoints not available:', err.message);
  }

  // Replication status
  fastify.get('/api/storage/replication/status', {
    preHandler: [authMiddleware, requirePermission('storage', 'get')]
  }, async (request, reply) => {
    try {
      const { getReplicatedStorage } = await import('../core/storage/ReplicatedStorage.js');
      const replicatedStorage = getReplicatedStorage();
      
      // Check if replication is enabled
      if (!replicatedStorage.storageManager) {
        return {
          enabled: false,
          message: 'Replication not configured'
        };
      }
      
      const status = await replicatedStorage.getReplicationStatus();
      return {
        enabled: true,
        status
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Observability endpoints
  console.log('Registering observability routes...');

  const { getPrometheusMetrics } = await import('../observability/PrometheusMetrics.js');
  const { getTracing: getObservabilityTracing } = await import('../observability/Tracing.js');
  const { getAlertEngine } = await import('../observability/AlertEngine.js');

  const prometheusMetrics = getPrometheusMetrics();
  await prometheusMetrics.initialize();

  const observabilityTracing = getObservabilityTracing();
  await observabilityTracing.initialize();

  const alertEngine = getAlertEngine();
  await alertEngine.initialize();

  // Prometheus metrics endpoint
  fastify.get('/metrics', async (request, reply) => {
    try {
      const metrics = await prometheusMetrics.export();
      reply.type('text/plain');
      return metrics;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Tracing endpoints
  fastify.get('/api/traces/:traceId', {
    preHandler: [authMiddleware, requirePermission('traces', 'get')]
  }, async (request, reply) => {
    try {
      const { traceId } = request.params;
      const trace = observabilityTracing.getTrace(traceId);
      
      if (!trace) {
        return reply.code(404).send({
          error: `Trace ${traceId} not found`
        });
      }
      
      return {
        trace
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Alert rule endpoints
  // List alert rules
  fastify.get('/api/alerts/rules', {
    preHandler: [authMiddleware, requirePermission('alerts', 'get')]
  }, async (request, reply) => {
    try {
      const rules = alertEngine.getRules();
      return {
        rules,
        count: rules.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get alert rule
  fastify.get('/api/alerts/rules/:id', {
    preHandler: [authMiddleware, requirePermission('alerts', 'get')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const rules = alertEngine.getRules();
      const rule = rules.find(r => r.id === id);
      
      if (!rule) {
        return reply.code(404).send({
          error: `Alert rule ${id} not found`
        });
      }
      
      return {
        rule
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Create alert rule
  fastify.post('/api/alerts/rules', {
    preHandler: [authMiddleware, requirePermission('alerts', 'create')]
  }, async (request, reply) => {
    try {
      const rule = await alertEngine.createRule(request.body);
      return {
        success: true,
        rule
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Update alert rule
  fastify.put('/api/alerts/rules/:id', {
    preHandler: [authMiddleware, requirePermission('alerts', 'update')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const rule = await alertEngine.updateRule(id, request.body);
      return {
        success: true,
        rule
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Delete alert rule
  fastify.delete('/api/alerts/rules/:id', {
    preHandler: [authMiddleware, requirePermission('alerts', 'delete')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      await alertEngine.deleteRule(id);
      return {
        success: true,
        message: `Alert rule ${id} deleted`
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({
          error: err.message
        });
      }
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get active alerts
  fastify.get('/api/alerts/active', {
    preHandler: [authMiddleware, requirePermission('alerts', 'get')]
  }, async (request, reply) => {
    try {
      const alerts = alertEngine.getActiveAlerts();
      return {
        alerts,
        count: alerts.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Test alert rule (manual trigger)
  fastify.post('/api/alerts/rules/:id/test', {
    preHandler: [authMiddleware, requirePermission('alerts', 'update')]
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const rules = alertEngine.getRules();
      const rule = rules.find(r => r.id === id);
      
      if (!rule) {
        return reply.code(404).send({
          error: `Alert rule ${id} not found`
        });
      }

      // Manually trigger alert
      await alertEngine.triggerAlert(rule);
      
      return {
        success: true,
        message: 'Alert triggered successfully'
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Backup and replication endpoints
  console.log('Registering backup and replication routes...');

  const { getBackupManager } = await import('../backup/BackupManager.js');
  const { getReplicationQueue } = await import('../replication/ReplicationQueue.js');

  const backupManager = getBackupManager();
  await backupManager.initialize();

  const replicationQueue = getReplicationQueue();
  await replicationQueue.initialize();

  // Backup endpoints
  // Create backup
  fastify.post('/api/backup/create', {
    preHandler: [authMiddleware, requirePermission('backup', 'create')]
  }, async (request, reply) => {
    try {
      const { name, options = {} } = request.body;
      
      if (!name) {
        return reply.code(400).send({
          error: 'name is required'
        });
      }

      const backup = await backupManager.createBackup(name, options);
      
      return {
        success: true,
        backup
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // List backups
  fastify.get('/api/backup/list', {
    preHandler: [authMiddleware, requirePermission('backup', 'get')]
  }, async (request, reply) => {
    try {
      const backups = await backupManager.listBackups();
      
      return {
        backups,
        count: backups.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Restore backup
  fastify.post('/api/backup/restore', {
    preHandler: [authMiddleware, requirePermission('backup', 'restore')]
  }, async (request, reply) => {
    try {
      const { file, options = {} } = request.body;
      
      if (!file) {
        return reply.code(400).send({
          error: 'file is required'
        });
      }

      const result = await backupManager.restoreBackup(file, options);
      
      return {
        success: true,
        result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Delete backup
  fastify.delete('/api/backup/:name', {
    preHandler: [authMiddleware, requirePermission('backup', 'delete')]
  }, async (request, reply) => {
    try {
      const { name } = request.params;
      const result = await backupManager.deleteBackup(name);
      
      return {
        success: result.success,
        message: result.message
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Replication endpoints
  // Append operation to replication log
  fastify.post('/api/replication/append', {
    preHandler: [authMiddleware, requirePermission('replication', 'write')]
  }, async (request, reply) => {
    try {
      const { operation } = request.body;
      
      if (!operation || !operation.type || !operation.key) {
        return reply.code(400).send({
          error: 'operation with type and key is required'
        });
      }

      const operationId = await replicationQueue.append(operation);
      
      return {
        success: true,
        operationId
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Acknowledge operation
  fastify.post('/api/replication/ack', {
    preHandler: [authMiddleware, requirePermission('replication', 'write')]
  }, async (request, reply) => {
    try {
      const { operationId, nodeId } = request.body;
      
      if (!operationId) {
        return reply.code(400).send({
          error: 'operationId is required'
        });
      }

      const result = await replicationQueue.acknowledge(operationId, nodeId || 'default');
      
      return {
        success: true,
        result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get pending operations
  fastify.get('/api/replication/pending', {
    preHandler: [authMiddleware, requirePermission('replication', 'get')]
  }, async (request, reply) => {
    try {
      const { nodeId } = request.query;
      const operations = replicationQueue.getPendingOperations(nodeId || null);
      
      return {
        operations,
        count: operations.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get operations since sequence
  fastify.get('/api/replication/operations', {
    preHandler: [authMiddleware, requirePermission('replication', 'get')]
  }, async (request, reply) => {
    try {
      const { since = 0 } = request.query;
      const operations = await replicationQueue.getOperationsSince(parseInt(since));
      
      return {
        operations,
        count: operations.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get replication status
  fastify.get('/api/replication/status', {
    preHandler: [authMiddleware, requirePermission('replication', 'get')]
  }, async (request, reply) => {
    try {
      const status = replicationQueue.getStatus();
      
      return {
        status
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Replay log
  fastify.post('/api/replication/replay', {
    preHandler: [authMiddleware, requirePermission('replication', 'execute')]
  }, async (request, reply) => {
    try {
      const { fromSequence = 0 } = request.body;
      const results = await replicationQueue.replayLog(fromSequence);
      
      return {
        success: true,
        results
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Reconcile state
  fastify.post('/api/replication/reconcile', {
    preHandler: [authMiddleware, requirePermission('replication', 'execute')]
  }, async (request, reply) => {
    try {
      const { otherNodeSequence, otherNodeOperations } = request.body;
      
      if (otherNodeSequence === undefined || !otherNodeOperations) {
        return reply.code(400).send({
          error: 'otherNodeSequence and otherNodeOperations are required'
        });
      }

      const results = await replicationQueue.reconcileState(
        otherNodeSequence,
        otherNodeOperations
      );
      
      return {
        success: true,
        results
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Immutable audit log endpoints
  console.log('Registering immutable audit log routes...');

  const { getImmutableLog } = await import('../audit/ImmutableLog.js');
  const immutableLog = getImmutableLog();
  await immutableLog.initialize();

  // List segments
  fastify.get('/api/audit/immutable/segments', {
    preHandler: [authMiddleware, requirePermission('audit', 'get')]
  }, async (request, reply) => {
    try {
      const segments = await immutableLog.listSegments();
      const totalEntries = await immutableLog.getTotalEntries();
      
      return {
        segments,
        totalEntries,
        count: segments.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // View segment
  fastify.get('/api/audit/immutable/segments/:segment', {
    preHandler: [authMiddleware, requirePermission('audit', 'get')]
  }, async (request, reply) => {
    try {
      const { segment } = request.params;
      const segmentData = await immutableLog.readSegment(parseInt(segment));
      
      return {
        segment: segmentData
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Verify log
  fastify.post('/api/audit/immutable/verify', {
    preHandler: [authMiddleware, requirePermission('audit', 'verify')]
  }, async (request, reply) => {
    try {
      const { segmentNumber } = request.body;
      const results = await immutableLog.verify(segmentNumber || null);
      
      return {
        success: results.valid,
        results
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get entries for tenant
  fastify.get('/api/audit/immutable/tenant/:tenant', {
    preHandler: [authMiddleware, requirePermission('audit', 'get')]
  }, async (request, reply) => {
    try {
      const { tenant } = request.params;
      const { limit = 100, offset = 0 } = request.query;
      const entries = await immutableLog.getEntriesForTenant(
        tenant,
        parseInt(limit),
        parseInt(offset)
      );
      
      return {
        entries,
        count: entries.length
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Set tenant immutable logging
  fastify.post('/api/audit/immutable/tenant/:tenant/immutable', {
    preHandler: [authMiddleware, requirePermission('audit', 'update')]
  }, async (request, reply) => {
    try {
      const { tenant } = request.params;
      const { enabled } = request.body;
      
      const result = await immutableLog.setTenantImmutable(tenant, enabled !== false);
      
      return {
        success: true,
        result
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get tenant immutable logging status
  fastify.get('/api/audit/immutable/tenant/:tenant/immutable', {
    preHandler: [authMiddleware, requirePermission('audit', 'get')]
  }, async (request, reply) => {
    try {
      const { tenant } = request.params;
      const enabled = await immutableLog.getTenantImmutable(tenant);
      
      return {
        tenant,
        immutableLogging: enabled
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Region Export/Import endpoints
  // Export region
  fastify.post('/api/region/export', {
    preHandler: [authMiddleware, requirePermission('region', 'export')]
  }, async (request, reply) => {
    try {
      const { tenant } = request.body;
      
      if (!tenant) {
        return reply.code(400).send({
          error: 'tenant is required'
        });
      }

      const { getRegionExporter } = await import('../region/RegionExporter.js');
      const exporter = getRegionExporter();
      
      // Set runtime dependencies
      exporter.setFunctionRuntime(functionRuntime);
      exporter.setTriggerManager(triggerManager);
      exporter.setPluginRegistry(getPluginRegistry());
      exporter.setIdentityStore(getIdentityStore());
      
      const exportResult = await exporter.exportRegion(tenant, {
        includeStorage: true,
        includeSecrets: true,
        includeFunctions: true,
        includeTriggers: true,
        includePlugins: true,
        includeRBAC: true,
        includeAuditLogs: true
      });

      // Save to temporary file
      const { mkdir } = await import('fs/promises');
      const { join } = await import('path');
      const tempDir = './data/exports';
      await mkdir(tempDir, { recursive: true });
      
      const fileName = `region-${tenant}-${Date.now()}.lcregion`;
      const filePath = join(tempDir, fileName);
      await exporter.saveToFile(exportResult, filePath);

      // Return download URL (relative path for now)
      return {
        success: true,
        tenant,
        exportedAt: exportResult.metadata.exportedAt,
        size: exportResult.metadata.size,
        integrityHash: exportResult.metadata.integrityHash,
        signature: exportResult.metadata.signature,
        downloadUrl: `/api/region/download/${fileName}`
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Download exported region file
  fastify.get('/api/region/download/:fileName', {
    preHandler: [authMiddleware, requirePermission('region', 'export')]
  }, async (request, reply) => {
    try {
      const { fileName } = request.params;
      const { readFile } = await import('fs/promises');
      const { join } = await import('path');
      
      const filePath = join('./data/exports', fileName);
      const fileContent = await readFile(filePath, 'utf-8');
      
      reply.type('application/json');
      reply.header('Content-Disposition', `attachment; filename="${fileName}"`);
      return fileContent;
    } catch (err) {
      return reply.code(404).send({
        error: 'Export file not found'
      });
    }
  });

  // Import region
  fastify.post('/api/region/import', {
    preHandler: [authMiddleware, requirePermission('region', 'import')]
  }, async (request, reply) => {
    try {
      const { file, overwrite: overwriteFlag = false, dryRun: dryRunFlag = false } = request.body;
      
      if (!file) {
        return reply.code(400).send({
          error: 'file is required (base64 encoded)'
        });
      }

      // Save uploaded file temporarily
      const { mkdir, writeFile } = await import('fs/promises');
      const { join } = await import('path');
      const tempDir = './data/imports';
      await mkdir(tempDir, { recursive: true });
      
      const fileName = `import-${Date.now()}.lcregion`;
      const filePath = join(tempDir, fileName);
      // Decode base64 file content
      await writeFile(filePath, Buffer.from(file, 'base64'), 'utf-8');

      // Import region
      const { getRegionImporter } = await import('../region/RegionImporter.js');
      const importer = getRegionImporter();
      
      // Set runtime dependencies
      importer.setFunctionRuntime(functionRuntime);
      importer.setTriggerManager(triggerManager);
      importer.setPluginRegistry(getPluginRegistry());
      importer.setIdentityStore(getIdentityStore());
      
      const importResult = await importer.importRegion(filePath, {
        overwrite,
        dryRun
      });

      // Clean up temporary file
      try {
        const { unlink } = await import('fs/promises');
        await unlink(filePath);
      } catch (err) {
        // Ignore cleanup errors
      }

      return {
        success: true,
        ...importResult
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Federation endpoints
  // Handshake endpoint
  fastify.post('/api/federation/handshake', async (request, reply) => {
    try {
      const { getFederationManager } = await import('../federation/FederationManager.js');
      const federationManager = getFederationManager();
      await federationManager.initialize();

      const result = await federationManager.handleHandshake(request.body);
      return result;
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });

  // Heartbeat endpoint
  fastify.post('/api/federation/heartbeat', async (request, reply) => {
    try {
      return {
        success: true,
        timestamp: Date.now()
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Add federated region
  fastify.post('/api/federation/regions', {
    preHandler: [authMiddleware, requirePermission('federation', 'manage')]
  }, async (request, reply) => {
    try {
      const { url, regionId } = request.body;

      if (!url) {
        return reply.code(400).send({
          error: 'url is required'
        });
      }

      const { getFederationManager } = await import('../federation/FederationManager.js');
      const federationManager = getFederationManager();
      await federationManager.initialize();

      const result = await federationManager.addRegion(url, regionId);
      return result;
    } catch (err) {
      return reply.code(500).send({
        success: false,
        error: err.message
      });
    }
  });

  // List federated regions
  fastify.get('/api/federation/regions', {
    preHandler: [optionalAuth]
  }, async (request, reply) => {
    try {
      const { getFederationManager } = await import('../federation/FederationManager.js');
      const federationManager = getFederationManager();
      await federationManager.initialize();

      const regions = await federationManager.listRegions();
      return { 
        regions: regions || [],
        count: regions ? regions.length : 0
      };
    } catch (err) {
      console.error('Error fetching federation regions:', err);
      return reply.code(500).send({
        regions: [],
        count: 0,
        error: err.message || 'Failed to fetch federation regions'
      });
    }
  });

  // Get federated region
  fastify.get('/api/federation/regions/:regionId', {
    preHandler: [authMiddleware, requirePermission('federation', 'get')]
  }, async (request, reply) => {
    try {
      const { regionId } = request.params;

      const { getFederationManager } = await import('../federation/FederationManager.js');
      const federationManager = getFederationManager();
      await federationManager.initialize();

      const region = await federationManager.getRegion(regionId);
      if (!region) {
        return reply.code(404).send({
          error: 'Region not found'
        });
      }

      return { region };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Remove federated region
  fastify.delete('/api/federation/regions/:regionId', {
    preHandler: [authMiddleware, requirePermission('federation', 'manage')]
  }, async (request, reply) => {
    try {
      const { regionId } = request.params;

      const { getFederationManager } = await import('../federation/FederationManager.js');
      const federationManager = getFederationManager();
      await federationManager.initialize();

      const result = await federationManager.removeRegion(regionId);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get public resource catalog
  fastify.get('/api/federation/catalog', async (request, reply) => {
    try {
      const { type, remote } = request.query;

      const { getPublicResourceCatalog } = await import('../federation/PublicResourceCatalog.js');
      const catalog = getPublicResourceCatalog();
      await catalog.initialize();

      if (remote === 'true') {
        const resources = await catalog.discoverRemoteResources(null, type || null);
        return {
          region: 'all',
          resources,
          count: resources.length
        };
      } else {
        const result = await catalog.getCatalog();
        if (type) {
          result.resources = result.resources.filter(r => r.type === type);
          result.count = result.resources.length;
        }
        return result;
      }
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Search resources
  fastify.get('/api/federation/catalog/search', {
    preHandler: [optionalAuth]
  }, async (request, reply) => {
    try {
      const { q, type } = request.query;

      const { getPublicResourceCatalog } = await import('../federation/PublicResourceCatalog.js');
      const catalog = getPublicResourceCatalog();
      await catalog.initialize();

      const resources = await catalog.searchResources(q || '', type || null);
      return {
        resources,
        count: resources.length,
        query: q || ''
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Publish resource
  fastify.post('/api/federation/catalog/publish', {
    preHandler: [authMiddleware, requirePermission('federation', 'publish')]
  }, async (request, reply) => {
    try {
      const { type, resourceId, resourceData } = request.body;

      if (!type || !resourceId || !resourceData) {
        return reply.code(400).send({
          error: 'type, resourceId, and resourceData are required'
        });
      }

      const { getPublicResourceCatalog } = await import('../federation/PublicResourceCatalog.js');
      const catalog = getPublicResourceCatalog();
      await catalog.initialize();

      let resource;
      if (type === 'function') {
        resource = await catalog.publishFunction(resourceId, resourceData, {
          publishedBy: request.user?.userId || 'system'
        });
      } else if (type === 'plugin') {
        resource = await catalog.publishPlugin(resourceId, resourceData, {
          publishedBy: request.user?.userId || 'system'
        });
      } else if (type === 'api') {
        resource = await catalog.publishAPI(resourceId, resourceData, {
          publishedBy: request.user?.userId || 'system'
        });
      } else {
        return reply.code(400).send({
          error: 'Invalid resource type. Must be function, plugin, or api'
        });
      }

      return {
        success: true,
        resource
      };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Unpublish resource
  fastify.delete('/api/federation/catalog/:resourceId', {
    preHandler: [authMiddleware, requirePermission('federation', 'publish')]
  }, async (request, reply) => {
    try {
      const { resourceId } = request.params;

      const { getPublicResourceCatalog } = await import('../federation/PublicResourceCatalog.js');
      const catalog = getPublicResourceCatalog();
      await catalog.initialize();

      const result = await catalog.unpublishResource(resourceId);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Send message via relay
  fastify.post('/api/federation/relay/send', {
    preHandler: [authMiddleware, requirePermission('federation', 'send')]
  }, async (request, reply) => {
    try {
      const { targetRegionId, message, options } = request.body;

      if (!targetRegionId || !message) {
        return reply.code(400).send({
          error: 'targetRegionId and message are required'
        });
      }

      const { getMessageRelay } = await import('../federation/MessageRelay.js');
      const relay = getMessageRelay();
      await relay.initialize();

      const result = await relay.sendMessage(targetRegionId, message, options || {});
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Receive message via relay
  fastify.post('/api/federation/message', async (request, reply) => {
    try {
      const { getMessageRelay } = await import('../federation/MessageRelay.js');
      const relay = getMessageRelay();
      await relay.initialize();

      const result = await relay.handleIncomingMessage(request.body);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get relay statistics
  fastify.get('/api/federation/relay/stats', {
    preHandler: [optionalAuth]
  }, async (request, reply) => {
    try {
      const { getMessageRelay } = await import('../federation/MessageRelay.js');
      const relay = getMessageRelay();
      await relay.initialize();

      const stats = await relay.getQueueStats();
      return { stats };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get message status
  fastify.get('/api/federation/relay/message/:messageId', {
    preHandler: [authMiddleware, requirePermission('federation', 'get')]
  }, async (request, reply) => {
    try {
      const { messageId } = request.params;

      const { getMessageRelay } = await import('../federation/MessageRelay.js');
      const relay = getMessageRelay();
      await relay.initialize();

      const status = await relay.getMessageStatus(messageId);
      if (!status) {
        return reply.code(404).send({
          error: 'Message not found'
        });
      }

      return { status };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // S3-compatible Object Store endpoints
  // Create bucket
  fastify.put('/api/s3/buckets/:bucketName', {
    preHandler: [authMiddleware, requirePermission('storage', 'create')]
  }, async (request, reply) => {
    try {
      const { bucketName } = request.params;

      const { getObjectStore } = await import('../objectstore/ObjectStore.js');
      const objectStore = getObjectStore();
      await objectStore.initialize();

      const bucket = await objectStore.createBucket(bucketName);
      return reply.code(200).send(bucket);
    } catch (err) {
      if (err.message.includes('already exists')) {
        return reply.code(409).send({ error: err.message });
      }
      return reply.code(500).send({ error: err.message });
    }
  });

  // List buckets
  fastify.get('/api/s3/buckets', {
    preHandler: [authMiddleware, requirePermission('storage', 'get')]
  }, async (request, reply) => {
    try {
      const { getObjectStore } = await import('../objectstore/ObjectStore.js');
      const objectStore = getObjectStore();
      await objectStore.initialize();

      const buckets = await objectStore.listBuckets();
      return { buckets };
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Delete bucket
  fastify.delete('/api/s3/buckets/:bucketName', {
    preHandler: [authMiddleware, requirePermission('storage', 'delete')]
  }, async (request, reply) => {
    try {
      const { bucketName } = request.params;

      const { getObjectStore } = await import('../objectstore/ObjectStore.js');
      const objectStore = getObjectStore();
      await objectStore.initialize();

      await objectStore.deleteBucket(bucketName);
      return reply.code(204).send();
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({ error: err.message });
      }
      if (err.message.includes('not empty')) {
        return reply.code(409).send({ error: err.message });
      }
      return reply.code(500).send({ error: err.message });
    }
  });

  // Put object (check for multipart upload first)
  fastify.put('/api/s3/objects/:bucketName/:objectKey*', {
    preHandler: [authMiddleware, requirePermission('storage', 'create')]
  }, async (request, reply) => {
    try {
      const { bucketName, objectKey } = request.params;
      const fullKey = objectKey + (request.params['*'] || '');
      const { uploadId, partNumber } = request.query;

      // Handle multipart upload part
      if (uploadId && partNumber) {
        const { getObjectStore } = await import('../objectstore/ObjectStore.js');
        const objectStore = getObjectStore();
        await objectStore.initialize();

        // Get data from request body
        const data = request.isMultipart ? await request.file() : request.body;
        let buffer;
        
        if (request.isMultipart && data) {
          buffer = await data.toBuffer();
        } else if (Buffer.isBuffer(data)) {
          buffer = data;
        } else {
          // Try to get raw body from request
          if (request.body && Buffer.isBuffer(request.body)) {
            buffer = request.body;
          } else {
            buffer = Buffer.from(JSON.stringify(data), 'utf-8');
          }
        }

        const result = await objectStore.uploadPart(
          bucketName,
          fullKey,
          uploadId,
          parseInt(partNumber),
          buffer
        );

        return reply.code(200).send({
          etag: result.etag
        });
      }

      // Regular put object
      const { getObjectStore } = await import('../objectstore/ObjectStore.js');
      const objectStore = getObjectStore();
      await objectStore.initialize();

      // Get data from request body
      const data = request.isMultipart ? await request.file() : request.body;
      let buffer;
      
      if (request.isMultipart && data) {
        buffer = await data.toBuffer();
      } else if (Buffer.isBuffer(data)) {
        buffer = data;
      } else {
        // Try to get raw body from request
        if (request.body && Buffer.isBuffer(request.body)) {
          buffer = request.body;
        } else {
          buffer = Buffer.from(JSON.stringify(data), 'utf-8');
        }
      }

      const result = await objectStore.putObject(bucketName, fullKey, buffer, {
        contentType: request.headers['content-type'] || 'application/octet-stream',
        metadata: {}
      });

      return reply.code(200).send({
        etag: result.etag,
        size: result.size
      });
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({ error: err.message });
      }
      return reply.code(500).send({ error: err.message });
    }
  });

  // Get object
  fastify.get('/api/s3/objects/:bucketName/:objectKey*', {
    preHandler: [authMiddleware, requirePermission('storage', 'get')]
  }, async (request, reply) => {
    try {
      const { bucketName, objectKey } = request.params;
      const fullKey = objectKey + (request.params['*'] || '');

      const { getObjectStore } = await import('../objectstore/ObjectStore.js');
      const objectStore = getObjectStore();
      await objectStore.initialize();

      const { data, metadata } = await objectStore.getObject(bucketName, fullKey);

      reply.header('Content-Type', metadata.contentType || 'application/octet-stream');
      reply.header('ETag', metadata.etag || '');
      reply.header('Content-Length', data.length);

      return reply.code(200).send(data);
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({ error: err.message });
      }
      return reply.code(500).send({ error: err.message });
    }
  });

  // Delete object (check for multipart abort first)
  fastify.delete('/api/s3/objects/:bucketName/:objectKey*', {
    preHandler: [authMiddleware, requirePermission('storage', 'delete')]
  }, async (request, reply) => {
    try {
      const { bucketName, objectKey } = request.params;
      const fullKey = objectKey + (request.params['*'] || '');
      const { uploadId } = request.query;

      // Handle multipart upload abort
      if (uploadId) {
        const { getObjectStore } = await import('../objectstore/ObjectStore.js');
        const objectStore = getObjectStore();
        await objectStore.initialize();

        await objectStore.abortMultipartUpload(bucketName, fullKey, uploadId);
        return reply.code(204).send();
      }

      // Regular delete object
      const { getObjectStore } = await import('../objectstore/ObjectStore.js');
      const objectStore = getObjectStore();
      await objectStore.initialize();

      await objectStore.deleteObject(bucketName, fullKey);
      return reply.code(204).send();
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({ error: err.message });
      }
      return reply.code(500).send({ error: err.message });
    }
  });

  // List objects
  fastify.get('/api/s3/objects/:bucketName', {
    preHandler: [authMiddleware, requirePermission('storage', 'get')]
  }, async (request, reply) => {
    try {
      const { bucketName } = request.params;
      const { prefix, maxKeys } = request.query;

      const { getObjectStore } = await import('../objectstore/ObjectStore.js');
      const objectStore = getObjectStore();
      await objectStore.initialize();

      const result = await objectStore.listObjects(bucketName, {
        prefix: prefix || '',
        maxKeys: maxKeys ? parseInt(maxKeys) : 1000
      });

      return {
        objects: result.objects,
        isTruncated: result.isTruncated
      };
    } catch (err) {
      if (err.message.includes('not found')) {
        return reply.code(404).send({ error: err.message });
      }
      return reply.code(500).send({ error: err.message });
    }
  });

  // Initiate multipart upload or complete multipart upload
  fastify.post('/api/s3/objects/:bucketName/:objectKey*', {
    preHandler: [authMiddleware, requirePermission('storage', 'create')]
  }, async (request, reply) => {
    try {
      const { bucketName, objectKey } = request.params;
      const fullKey = objectKey + (request.params['*'] || '');
      const { uploads, uploadId } = request.query;

      const { getObjectStore } = await import('../objectstore/ObjectStore.js');
      const objectStore = getObjectStore();
      await objectStore.initialize();

      // Complete multipart upload
      if (uploadId) {
        const { parts } = request.body;
        if (!parts || !Array.isArray(parts)) {
          return reply.code(400).send({ error: 'parts array is required' });
        }

        const result = await objectStore.completeMultipartUpload(
          bucketName,
          fullKey,
          uploadId,
          parts
        );

        return reply.code(200).send({
          bucket: bucketName,
          key: fullKey,
          etag: result.etag,
          size: result.size
        });
      }

      // Initiate multipart upload (uploads query parameter should be present)
      if (uploads === undefined) {
        return reply.code(400).send({ error: 'uploads query parameter is required' });
      }

      const result = await objectStore.initiateMultipartUpload(bucketName, fullKey, {
        contentType: request.headers['content-type'] || 'application/octet-stream',
        metadata: request.body?.metadata || {}
      });

      return reply.code(200).send({
        bucket: bucketName,
        key: fullKey,
        uploadId: result.uploadId
      });
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });




  // Service Mesh endpoints
  // Register service in mesh
  fastify.post('/api/mesh/services', {
    preHandler: [authMiddleware, requirePermission('mesh', 'manage')]
  }, async (request, reply) => {
    try {
      const { serviceId, tenant, address, port, metadata } = request.body;

      if (!serviceId || !tenant) {
        return reply.code(400).send({
          error: 'serviceId and tenant are required'
        });
      }

      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const result = await mesh.registerService(serviceId, tenant, {
        address: address || 'localhost',
        port: port || 3001,
        metadata: metadata || {}
      });

      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // List services
  fastify.get('/api/mesh/services', {
    preHandler: [authMiddleware, requirePermission('mesh', 'get')]
  }, async (request, reply) => {
    try {
      const { tenant } = request.query;

      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const services = await mesh.listServices(tenant || null);
      return { services };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get service certificate
  fastify.get('/api/mesh/services/:serviceId/certificate', {
    preHandler: [authMiddleware, requirePermission('mesh', 'get')]
  }, async (request, reply) => {
    try {
      const { serviceId } = request.params;

      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const certData = await mesh.getServiceCertificate(serviceId);
      if (!certData) {
        return reply.code(404).send({
          error: 'Service certificate not found'
        });
      }

      return certData;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get CA certificate
  fastify.get('/api/mesh/ca', {
    preHandler: [authMiddleware, requirePermission('mesh', 'get')]
  }, async (request, reply) => {
    try {
      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const caCert = mesh.getCACertificate();
      return { certificate: caCert };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Resolve DNS
  fastify.get('/api/mesh/dns/resolve', {
    preHandler: [authMiddleware, requirePermission('mesh', 'get')]
  }, async (request, reply) => {
    try {
      const { fqdn } = request.query;

      if (!fqdn) {
        return reply.code(400).send({
          error: 'fqdn is required'
        });
      }

      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const result = await mesh.resolveDNS(fqdn);
      if (!result) {
        return reply.code(404).send({
          error: 'DNS record not found'
        });
      }

      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Add route
  fastify.post('/api/mesh/routes', {
    preHandler: [authMiddleware, requirePermission('mesh', 'manage')]
  }, async (request, reply) => {
    try {
      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const route = await mesh.addRoute(request.body);
      return route;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // List routes
  fastify.get('/api/mesh/routes', {
    preHandler: [authMiddleware, requirePermission('mesh', 'get')]
  }, async (request, reply) => {
    try {
      const { source } = request.query;

      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const routes = await mesh.listRoutes(source || null);
      return { routes };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Remove route
  fastify.delete('/api/mesh/routes/:routeId', {
    preHandler: [authMiddleware, requirePermission('mesh', 'manage')]
  }, async (request, reply) => {
    try {
      const { routeId } = request.params;

      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const result = await mesh.removeRoute(routeId);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Add ACL rule
  fastify.post('/api/mesh/services/:serviceId/acl', {
    preHandler: [authMiddleware, requirePermission('mesh', 'manage')]
  }, async (request, reply) => {
    try {
      const { serviceId } = request.params;

      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const rule = await mesh.addACLRule(serviceId, request.body);
      return rule;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // List ACL rules
  fastify.get('/api/mesh/services/:serviceId/acl', {
    preHandler: [authMiddleware, requirePermission('mesh', 'get')]
  }, async (request, reply) => {
    try {
      const { serviceId } = request.params;

      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const acl = mesh.aclRules.get(serviceId) || { allow: [], block: [] };
      return { serviceId, acl };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Remove ACL rule
  fastify.delete('/api/mesh/services/:serviceId/acl/:ruleId', {
    preHandler: [authMiddleware, requirePermission('mesh', 'manage')]
  }, async (request, reply) => {
    try {
      const { serviceId, ruleId } = request.params;

      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const result = await mesh.removeACLRule(serviceId, ruleId);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Check ACL
  fastify.post('/api/mesh/acl/check', {
    preHandler: [authMiddleware, requirePermission('mesh', 'get')]
  }, async (request, reply) => {
    try {
      const { sourceServiceId, targetServiceId } = request.body;

      if (!sourceServiceId || !targetServiceId) {
        return reply.code(400).send({
          error: 'sourceServiceId and targetServiceId are required'
        });
      }

      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const result = await mesh.checkACL(sourceServiceId, targetServiceId);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get mesh status
  fastify.get('/api/mesh/status', {
    preHandler: [authMiddleware, requirePermission('mesh', 'get')]
  }, async (request, reply) => {
    try {
      const { getServiceMeshManager } = await import('../mesh/ServiceMeshManager.js');
      const mesh = getServiceMeshManager();
      await mesh.initialize();

      const status = await mesh.getMeshStatus();
      return status;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Transaction endpoints
  // Begin transaction
  fastify.post('/api/tx/begin', {
    preHandler: [authMiddleware, requirePermission('transactions', 'create')]
  }, async (request, reply) => {
    try {
      const { timeout, isolation, mode } = request.body;

      const { getTransactionManager } = await import('../transactions/TransactionManager.js');
      const txManager = getTransactionManager();
      await txManager.initialize();

      const { txId, transaction } = await txManager.begin({
        timeout: timeout || 30000,
        isolation: isolation || 'read-committed',
        mode: mode || '2pc'
      });

      return { txId, transaction };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Commit transaction
  fastify.post('/api/tx/:txId/commit', {
    preHandler: [authMiddleware, requirePermission('transactions', 'manage')]
  }, async (request, reply) => {
    try {
      const { txId } = request.params;

      const { getTransactionManager } = await import('../transactions/TransactionManager.js');
      const txManager = getTransactionManager();
      await txManager.initialize();

      const result = await txManager.commit(txId);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Abort transaction
  fastify.post('/api/tx/:txId/abort', {
    preHandler: [authMiddleware, requirePermission('transactions', 'manage')]
  }, async (request, reply) => {
    try {
      const { txId } = request.params;

      const { getTransactionManager } = await import('../transactions/TransactionManager.js');
      const txManager = getTransactionManager();
      await txManager.initialize();

      const result = await txManager.abort(txId);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get transaction status
  fastify.get('/api/tx/:txId', {
    preHandler: [authMiddleware, requirePermission('transactions', 'get')]
  }, async (request, reply) => {
    try {
      const { txId } = request.params;

      const { getTransactionManager } = await import('../transactions/TransactionManager.js');
      const txManager = getTransactionManager();
      await txManager.initialize();

      const transaction = await txManager.getTransaction(txId);
      if (!transaction) {
        return reply.code(404).send({
          error: 'Transaction not found'
        });
      }

      return { transaction };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Add participant
  fastify.post('/api/tx/:txId/participants', {
    preHandler: [authMiddleware, requirePermission('transactions', 'manage')]
  }, async (request, reply) => {
    try {
      const { txId } = request.params;
      const participant = request.body;

      const { getTransactionManager } = await import('../transactions/TransactionManager.js');
      const txManager = getTransactionManager();
      await txManager.initialize();

      const result = await txManager.addParticipant(txId, participant);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Add operation
  fastify.post('/api/tx/:txId/operations', {
    preHandler: [authMiddleware, requirePermission('transactions', 'manage')]
  }, async (request, reply) => {
    try {
      const { txId } = request.params;
      const operation = request.body;

      const { getTransactionManager } = await import('../transactions/TransactionManager.js');
      const txManager = getTransactionManager();
      await txManager.initialize();

      const result = await txManager.addOperation(txId, operation);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Add compensation (Saga)
  fastify.post('/api/tx/:txId/compensations', {
    preHandler: [authMiddleware, requirePermission('transactions', 'manage')]
  }, async (request, reply) => {
    try {
      const { txId } = request.params;
      const compensation = request.body;

      const { getTransactionManager } = await import('../transactions/TransactionManager.js');
      const txManager = getTransactionManager();
      await txManager.initialize();

      const result = await txManager.addCompensation(txId, compensation);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Search endpoints
  // Create index
  fastify.post('/api/search/index/create', {
    preHandler: [authMiddleware, requirePermission('search', 'create')]
  }, async (request, reply) => {
    try {
      const { name, fields, analyzer, encrypted } = request.body;

      if (!name) {
        return reply.code(400).send({
          error: 'Index name is required'
        });
      }

      const { getInvertedIndex } = await import('../search/InvertedIndex.js');
      const indexEngine = getInvertedIndex();
      await indexEngine.initialize();

      const index = await indexEngine.createIndex(name, {
        fields: fields || ['*'],
        analyzer: analyzer || 'standard',
        encrypted: encrypted !== false // Default to true
      });

      return { index };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Index document
  fastify.post('/api/search/index/:indexName/documents', {
    preHandler: [authMiddleware, requirePermission('search', 'create')]
  }, async (request, reply) => {
    try {
      const { indexName } = request.params;
      const { documentId, document, fields, boost } = request.body;

      if (!documentId || !document) {
        return reply.code(400).send({
          error: 'documentId and document are required'
        });
      }

      const { getInvertedIndex } = await import('../search/InvertedIndex.js');
      const indexEngine = getInvertedIndex();
      await indexEngine.initialize();

      const result = await indexEngine.indexDocument(indexName, documentId, document, {
        fields,
        boost
      });

      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Search index
  fastify.post('/api/search/index/:indexName/search', {
    preHandler: [authMiddleware, requirePermission('search', 'get')]
  }, async (request, reply) => {
    try {
      const { indexName } = request.params;
      const { query, fields, limit, offset, minScore } = request.body;

      if (!query) {
        return reply.code(400).send({
          error: 'query is required'
        });
      }

      const { getInvertedIndex } = await import('../search/InvertedIndex.js');
      const indexEngine = getInvertedIndex();
      await indexEngine.initialize();

      const results = await indexEngine.search(indexName, query, {
        fields,
        limit: limit || 10,
        offset: offset || 0,
        minScore: minScore || 0.0
      });

      return results;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get index stats
  fastify.get('/api/search/index/:indexName/stats', {
    preHandler: [authMiddleware, requirePermission('search', 'get')]
  }, async (request, reply) => {
    try {
      const { indexName } = request.params;

      const { getInvertedIndex } = await import('../search/InvertedIndex.js');
      const indexEngine = getInvertedIndex();
      await indexEngine.initialize();

      const stats = await indexEngine.getIndexStats(indexName);
      return { stats };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // List indexes
  fastify.get('/api/search/indexes', {
    preHandler: [authMiddleware, requirePermission('search', 'get')]
  }, async (request, reply) => {
    try {
      const { getInvertedIndex } = await import('../search/InvertedIndex.js');
      const indexEngine = getInvertedIndex();
      await indexEngine.initialize();

      const indexes = await indexEngine.listIndexes();
      return { indexes };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Delete document
  fastify.delete('/api/search/index/:indexName/documents/:documentId', {
    preHandler: [authMiddleware, requirePermission('search', 'delete')]
  }, async (request, reply) => {
    try {
      const { indexName, documentId } = request.params;

      const { getInvertedIndex } = await import('../search/InvertedIndex.js');
      const indexEngine = getInvertedIndex();
      await indexEngine.initialize();

      const result = await indexEngine.deleteDocument(indexName, documentId);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Analytics endpoints
  // Create table
  fastify.post('/api/analytics/tables', {
    preHandler: [authMiddleware, requirePermission('analytics', 'create')]
  }, async (request, reply) => {
    try {
      const { name, schema } = request.body;

      if (!name || !schema) {
        return reply.code(400).send({
          error: 'Table name and schema are required'
        });
      }

      const { getColumnarStorage } = await import('../analytics/ColumnarStorage.js');
      const storage = getColumnarStorage();
      await storage.initialize();

      const table = await storage.createTable(name, schema);
      return { table };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Insert data
  fastify.post('/api/analytics/tables/:tableName/insert', {
    preHandler: [authMiddleware, requirePermission('analytics', 'create')]
  }, async (request, reply) => {
    try {
      const { tableName } = request.params;
      const { rows } = request.body;

      if (!rows) {
        return reply.code(400).send({
          error: 'rows are required'
        });
      }

      const { getColumnarStorage } = await import('../analytics/ColumnarStorage.js');
      const storage = getColumnarStorage();
      await storage.initialize();

      const result = await storage.insert(tableName, rows);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Query data
  fastify.post('/api/analytics/query', {
    preHandler: [authMiddleware, requirePermission('analytics', 'get')]
  }, async (request, reply) => {
    try {
      const { query } = request.body;

      if (!query) {
        return reply.code(400).send({
          error: 'query is required'
        });
      }

      const { getQueryEngine } = await import('../analytics/QueryEngine.js');
      const queryEngine = getQueryEngine();
      await queryEngine.initialize();

      const result = await queryEngine.execute(query);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get table stats
  fastify.get('/api/analytics/tables/:tableName/stats', {
    preHandler: [authMiddleware, requirePermission('analytics', 'get')]
  }, async (request, reply) => {
    try {
      const { tableName } = request.params;

      const { getColumnarStorage } = await import('../analytics/ColumnarStorage.js');
      const storage = getColumnarStorage();
      await storage.initialize();

      const stats = await storage.getTableStats(tableName);
      return { stats };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // List tables
  fastify.get('/api/analytics/tables', {
    preHandler: [authMiddleware, requirePermission('analytics', 'get')]
  }, async (request, reply) => {
    try {
      const { getColumnarStorage } = await import('../analytics/ColumnarStorage.js');
      const storage = getColumnarStorage();
      await storage.initialize();

      const tables = await storage.listTables();
      return { tables };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Policy endpoints
  // Create policy
  fastify.post('/api/policy/policies', {
    preHandler: [authMiddleware, requirePermission('policy', 'create')]
  }, async (request, reply) => {
    try {
      const { id, source, tenant } = request.body;

      if (!id || !source) {
        return reply.code(400).send({
          error: 'Policy id and source are required'
        });
      }

      const { getPolicyEngine } = await import('../policy/PolicyEngine.js');
      const policyEngine = getPolicyEngine();
      await policyEngine.initialize();

      const policy = await policyEngine.createPolicy(id, source, tenant || null);
      return { policy };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Validate policy
  fastify.post('/api/policy/validate', {
    preHandler: [authMiddleware, requirePermission('policy', 'get')]
  }, async (request, reply) => {
    try {
      const { source } = request.body;

      if (!source) {
        return reply.code(400).send({
          error: 'Policy source is required'
        });
      }

      const { getPolicyEngine } = await import('../policy/PolicyEngine.js');
      const policyEngine = getPolicyEngine();
      await policyEngine.initialize();

      const result = policyEngine.validatePolicy(source);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get policy
  fastify.get('/api/policy/policies/:policyId', {
    preHandler: [authMiddleware, requirePermission('policy', 'get')]
  }, async (request, reply) => {
    try {
      const { policyId } = request.params;

      const { getPolicyEngine } = await import('../policy/PolicyEngine.js');
      const policyEngine = getPolicyEngine();
      await policyEngine.initialize();

      const policy = await policyEngine.getPolicy(policyId);
      if (!policy) {
        return reply.code(404).send({
          error: 'Policy not found'
        });
      }

      return { policy };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // List policies
  fastify.get('/api/policy/policies', {
    preHandler: [authMiddleware, requirePermission('policy', 'get')]
  }, async (request, reply) => {
    try {
      const { tenant } = request.query;

      const { getPolicyEngine } = await import('../policy/PolicyEngine.js');
      const policyEngine = getPolicyEngine();
      await policyEngine.initialize();

      const policies = await policyEngine.listPolicies(tenant || null);
      return { policies };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Delete policy
  fastify.delete('/api/policy/policies/:policyId', {
    preHandler: [authMiddleware, requirePermission('policy', 'delete')]
  }, async (request, reply) => {
    try {
      const { policyId } = request.params;

      const { getPolicyEngine } = await import('../policy/PolicyEngine.js');
      const policyEngine = getPolicyEngine();
      await policyEngine.initialize();

      const result = await policyEngine.deletePolicy(policyId);
      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Assign policy to tenant
  fastify.post('/api/policy/tenants/:tenant/policies/:policyId', {
    preHandler: [authMiddleware, requirePermission('policy', 'manage')]
  }, async (request, reply) => {
    try {
      const { tenant, policyId } = request.params;

      const { getPolicyEngine } = await import('../policy/PolicyEngine.js');
      const policyEngine = getPolicyEngine();
      await policyEngine.initialize();

      await policyEngine.assignPolicyToTenant(tenant, policyId);
      return { success: true };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Remove policy from tenant
  fastify.delete('/api/policy/tenants/:tenant/policies/:policyId', {
    preHandler: [authMiddleware, requirePermission('policy', 'manage')]
  }, async (request, reply) => {
    try {
      const { tenant, policyId } = request.params;

      const { getPolicyEngine } = await import('../policy/PolicyEngine.js');
      const policyEngine = getPolicyEngine();
      await policyEngine.initialize();

      await policyEngine.removePolicyFromTenant(tenant, policyId);
      return { success: true };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Test policy evaluation
  fastify.post('/api/policy/policies/:policyId/evaluate', {
    preHandler: [authMiddleware, requirePermission('policy', 'get')]
  }, async (request, reply) => {
    try {
      const { policyId } = request.params;
      const { input, data } = request.body;

      const { getPolicyEngine } = await import('../policy/PolicyEngine.js');
      const policyEngine = getPolicyEngine();
      await policyEngine.initialize();

      const results = await policyEngine.evaluate(policyId, input || {}, data || {});
      return { results };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Edge networking endpoints
  // Announce node
  fastify.post('/api/edge/announce', {
    preHandler: [authMiddleware, requirePermission('edge', 'manage')]
  }, async (request, reply) => {
    try {
      const { address, capabilities, metadata } = request.body;

      const { getEdgeNetworking } = await import('../cluster/networking/EdgeNetworking.js');
      const edgeNetworking = getEdgeNetworking();
      await edgeNetworking.initialize();

      const announcement = await edgeNetworking.announce({
        address,
        capabilities,
        metadata
      });

      return { announcement };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // List peers
  fastify.get('/api/edge/peers', {
    preHandler: [authMiddleware, requirePermission('edge', 'get')]
  }, async (request, reply) => {
    try {
      const { getEdgeNetworking } = await import('../cluster/networking/EdgeNetworking.js');
      const edgeNetworking = getEdgeNetworking();
      await edgeNetworking.initialize();

      const peers = await edgeNetworking.getPeers();
      return { peers };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Connect to peer
  fastify.post('/api/edge/connect', {
    preHandler: [authMiddleware, requirePermission('edge', 'manage')]
  }, async (request, reply) => {
    try {
      const { address, port, peerId } = request.body;

      if (!address || !port) {
        return reply.code(400).send({
          error: 'address and port are required'
        });
      }

      const { getEdgeNetworking } = await import('../cluster/networking/EdgeNetworking.js');
      const edgeNetworking = getEdgeNetworking();
      await edgeNetworking.initialize();

      const result = await edgeNetworking.connectToPeer(address, parseInt(port), {
        peerId
      });

      return result;
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  // Get edge status
  fastify.get('/api/edge/status', {
    preHandler: [authMiddleware, requirePermission('edge', 'get')]
  }, async (request, reply) => {
    try {
      const { getEdgeNetworking } = await import('../cluster/networking/EdgeNetworking.js');
      const edgeNetworking = getEdgeNetworking();
      await edgeNetworking.initialize();

      const status = await edgeNetworking.getStatus();
      return { status };
    } catch (err) {
      return reply.code(500).send({
        error: err.message
      });
    }
  });

  console.log('✓ All API routes registered successfully');
}

