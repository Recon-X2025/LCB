import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { loadServices, registerServiceRoutes } from './core/service-loader.js';
import { loadFunctions, setServiceRegistry } from './core/function-engine.js';
import { getStorageManager } from './core/storage/StorageManager.js';
import { initializeCluster, getClusterManager } from './cluster/ClusterManager.js';
import { initializePluginRegistry } from './plugins/PluginRegistry.js';
import { registerPluginRoutes } from './plugins/PluginRoutes.js';
import { initializeIdentityStore } from './auth/IdentityStore.js';
import { registerRoutes } from './api/routes.js';

const fastify = Fastify({
  logger: true
});

// Load config before registering security-sensitive plugins.
let config = {};
try {
  if (existsSync('./config.json')) {
    const configContent = await readFile('./config.json', 'utf-8');
    config = JSON.parse(configContent);
  }
} catch (err) {
  console.warn('Could not load config.json, using defaults:', err.message);
}

// Restrict credentialed CORS to explicitly configured origins.
const configuredOrigins = config.security?.corsOrigins ?? process.env.LCB_CORS_ORIGINS;
const allowedOrigins = (Array.isArray(configuredOrigins)
  ? configuredOrigins
  : typeof configuredOrigins === 'string'
    ? configuredOrigins.split(',')
    : [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:3000',
        'http://127.0.0.1:3000'
      ])
  .map((origin) => origin.trim())
  .filter(Boolean);

await fastify.register(cors, {
  origin: (origin, callback) => {
    callback(null, !origin || allowedOrigins.includes(origin));
  },
  credentials: true
});

// Session IDs are opaque random values and are not signed. If signed cookies are
// introduced later, provide LCB_COOKIE_SECRET (at least 32 characters).
const cookieSecret = process.env.LCB_COOKIE_SECRET || config.security?.cookieSecret;
if (cookieSecret && cookieSecret.length < 32) {
  throw new Error('LCB_COOKIE_SECRET must contain at least 32 characters');
}
await fastify.register(cookie, cookieSecret ? { secret: cookieSecret } : {});

// Initialize cluster if enabled
let clusterManager = null;
if (config.cluster?.enabled) {
  clusterManager = await initializeCluster({
    nodeId: config.cluster.nodeId,
    port: 3001,
    clusterPort: config.cluster.clusterPort || 8889,
    replicationFactor: config.cluster.replicationFactor || 3
  });
  console.log('✓ Cluster manager initialized');
}

// Initialize storage manager
const storageManager = getStorageManager();
await storageManager.initialize();
console.log('✓ Storage manager initialized');

// Initialize identity store
await initializeIdentityStore(storageManager);
console.log('✓ Identity store initialized');

// Load application services needed by Internal V1 app lifecycle routes.
const serviceRegistry = await loadServices();

// Function execution, triggers and plugin loading are intentionally not started
// in Internal V1. Deferred function routes are unavailable until sandbox isolation
// has been implemented and reviewed.
try {
  await registerRoutes(fastify, serviceRegistry, null, null);
  console.log('✓ Core API routes registered (Internal V1)');
} catch (err) {
  console.error('✗ Failed to register core API routes:', err);
  throw err;
}

// Register only the additional routes required by Internal V1.
// Register security, backup and observability routes used by Internal V1.
try {
  const { registerSecurityRoutes } = await import('./api/security-routes.js');
  await registerSecurityRoutes(fastify);
  console.log('✓ Security routes registered');
} catch (err) {
  console.warn('Failed to register security routes:', err.message);
}

try {
  const { registerBackupRoutes } = await import('./api/backup-routes.js');
  await registerBackupRoutes(fastify);
  console.log('✓ Backup routes registered');
} catch (err) {
  console.warn('Failed to register backup routes:', err.message);
}

try {
  const { registerObservabilityRoutes } = await import('./api/observability-routes.js');
  await registerObservabilityRoutes(fastify);
  console.log('✓ Observability routes registered');
} catch (err) {
  console.warn('Failed to register observability routes:', err.message);
}

// Register service-specific routes
// Register service-specific routes
registerServiceRoutes(fastify);

// Initialize container runtime for Internal V1 application lifecycle management.
let containerManager = null;
try {
  const { getContainerManager } = await import('./containerRuntime/containerManager.js');
  containerManager = getContainerManager();
  await containerManager.initialize();
  console.log('✓ Container runtime initialized');
} catch (err) {
  console.warn('Container runtime initialization skipped:', err.message);
}

// Initialize backup and snapshot system
// Initialize package manager
try {
  const { getPackageInstaller } = await import('./packages/packageInstaller.js');
  const packageInstaller = getPackageInstaller();
  await packageInstaller.initialize();
  console.log('✓ Package manager initialized');
} catch (err) {
  console.warn('Failed to initialize package manager:', err.message);
}

// Initialize billing engine
try {
  const { getBillingAggregator } = await import('./billing/billingAggregator.js');
  const billingAggregator = getBillingAggregator();
  await billingAggregator.initialize();
  console.log('✓ Billing engine initialized');
} catch (err) {
  console.warn('Failed to initialize billing engine:', err.message);
}

// Initialize automation engine
try {
  const { getAutomationEngine } = await import('./automation/automationEngine.js');
  const { getAutomationScheduler } = await import('./automation/automationScheduler.js');
  const automationEngine = getAutomationEngine();
  const automationScheduler = getAutomationScheduler();
  await automationEngine.initialize();
  await automationScheduler.initialize();
  console.log('✓ Automation engine initialized');
} catch (err) {
  console.warn('Failed to initialize automation engine:', err.message);
}

// Initialize snapshot system
try {
  const { getSnapshotManager } = await import('./sync/snapshotManager.js');
  const { getSnapshotCompressor } = await import('./sync/snapshotCompressor.js');
  const { getSnapshotRestorer } = await import('./sync/snapshotRestorer.js');
  const snapshotManager = getSnapshotManager();
  const snapshotCompressor = getSnapshotCompressor();
  const snapshotRestorer = getSnapshotRestorer();
  await snapshotManager.initialize();
  await snapshotCompressor.initialize();
  await snapshotRestorer.initialize();
  console.log('✓ Snapshot system initialized');
} catch (err) {
  console.warn('Failed to initialize snapshot system:', err.message);
}

// Initialize audit logger
try {
  const { getAuditLogger } = await import('./audit/AuditLogger.js');
  const auditLogger = getAuditLogger();
  await auditLogger.initialize();
  console.log('✓ Audit logger initialized');
} catch (err) {
  console.warn('Failed to initialize audit logger:', err.message);
}

// Initialize policy engine and compliance
try {
  const { getPolicyEngine } = await import('./compliance/PolicyEngine.js');
  const { getRetentionJob } = await import('./compliance/RetentionJob.js');
  const policyEngine = getPolicyEngine();
  const retentionJob = getRetentionJob();
  await policyEngine.initialize();
  await retentionJob.initialize();
  
  // Schedule retention job (daily)
  retentionJob.schedule(24 * 60 * 60 * 1000);
  
  console.log('✓ Policy engine and compliance initialized');
} catch (err) {
  console.warn('Failed to initialize policy engine:', err.message);
}

// Initialize storage snapshot manager
try {
  const { getSnapshotManager } = await import('./core/storage/SnapshotManager.js');
  const snapshotManager = getSnapshotManager();
  await snapshotManager.initialize();
  console.log('✓ Storage snapshot manager initialized');
} catch (err) {
  console.warn('Failed to initialize storage snapshot manager:', err.message);
}

// Initialize observability (metrics, tracing, alerts)
try {
  const { getTracing } = await import('./observability/Tracing.js');
  const { getAlertEngine } = await import('./observability/AlertEngine.js');
  const tracing = getTracing();
  const alertEngine = getAlertEngine();
  await tracing.initialize();
  await alertEngine.initialize();
  console.log('✓ Observability initialized');
} catch (err) {
  console.warn('Failed to initialize observability:', err.message);
}

// Initialize backup and replication
try {
  const { getBackupManager } = await import('./backup/BackupManager.js');
  const { getReplicationQueue } = await import('./replication/ReplicationQueue.js');
  const backupManager = getBackupManager();
  const replicationQueue = getReplicationQueue();
  await backupManager.initialize();
  await replicationQueue.initialize();
  console.log('✓ Backup and replication initialized');
} catch (err) {
  console.warn('Failed to initialize backup and replication:', err.message);
}

// Initialize immutable audit log
try {
  const { getImmutableLog } = await import('./audit/ImmutableLog.js');
  const immutableLog = getImmutableLog();
  await immutableLog.initialize();
  console.log('✓ Immutable audit log initialized');
} catch (err) {
  console.warn('Failed to initialize immutable audit log:', err.message);
}

// Initialize performance optimizations
try {
  const { getAsyncFileSystem } = await import('./core/fs/AsyncFileSystem.js');
  const asyncFS = getAsyncFileSystem();
  console.log('✓ Async file system initialized');
  
  const { getCryptoWorker } = await import('./core/workers/index.js');
  const cryptoWorker = getCryptoWorker();
  await cryptoWorker.initialize();
  console.log('✓ Crypto worker pool initialized');
} catch (err) {
  console.warn('Failed to initialize performance optimizations:', err.message);
}

// Initialize License Manager
try {
  const { getLicenseManager } = await import('./licensing/LicenseManager.js');
  const licenseManager = getLicenseManager();
  await licenseManager.initialize();
  console.log('✓ License Manager initialized');
} catch (err) {
  console.warn('Failed to initialize License Manager:', err.message);
}

// Initialize monitoring
try {
  const { startSystemMetricsCollection } = await import('./monitoring/systemMetrics.js');
  const { startClusterMetricsCollection } = await import('./monitoring/clusterMetrics.js');
  
  // Start system metrics collection
  startSystemMetricsCollection(5000); // Collect every 5 seconds
  
  // Start cluster metrics collection if cluster is enabled
  if (config.cluster?.enabled) {
    try {
      const clusterManager = getClusterManager();
      startClusterMetricsCollection(clusterManager, 10000); // Update every 10 seconds
    } catch (err) {
      console.warn('Could not start cluster metrics collection:', err.message);
    }
  }
  
  console.log('✓ Monitoring initialized');
} catch (err) {
  console.warn('Failed to initialize monitoring:', err.message);
}

// Shutdown endpoint for graceful stop
fastify.post('/api/shutdown', async (request, reply) => {
  reply.send({ message: 'Shutting down...' });
  setTimeout(() => {
    process.exit(0);
  }, 1000);
});

// Start server
const start = async () => {
  try {
    await fastify.listen({ port: 3001, host: '0.0.0.0' });
    console.log('🚀 Backend server running on http://localhost:3001');
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();

