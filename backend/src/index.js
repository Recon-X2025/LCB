import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import session from '@fastify/session';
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
import { registerEdgeRoutes } from './api/edge-routes.js';

const fastify = Fastify({
  logger: true
});

// Register CORS
await fastify.register(cors, {
  origin: true,
  credentials: true
});

// Register cookie support
await fastify.register(cookie, {
  secret: 'local-cloud-secret-key-change-in-production'
});

// Register health endpoint FIRST for immediate availability
fastify.get('/health', async (request, reply) => {
  return { status: 'ok', timestamp: new Date().toISOString() };
});
console.log('✓ Health endpoint registered (early)');

// Register session support (disabled - using IdentityStore for session management)
// await fastify.register(session, {
//   cookieName: 'sessionId',
//   secret: 'local-cloud-session-secret-change-in-production',
//   cookie: {
//     secure: false, // Set to true in production with HTTPS
//     httpOnly: true,
//     maxAge: 24 * 60 * 60 * 1000 // 24 hours
//   }
// });

// Load config
let config = {};
try {
  if (existsSync('./config.json')) {
    const configContent = await readFile('./config.json', 'utf-8');
    config = JSON.parse(configContent);
  }
} catch (err) {
  console.warn('Could not load config.json, using defaults');
}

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
let storageManager;
try {
  storageManager = getStorageManager();
  await storageManager.initialize();
  console.log('✓ Storage manager initialized');
} catch (err) {
  console.error('❌ Failed to initialize storage manager:', err.message);
  process.exit(1);
}

// Initialize identity store
try {
  await initializeIdentityStore(storageManager);
  console.log('✓ Identity store initialized');
} catch (err) {
  console.error('❌ Failed to initialize identity store:', err.message);
  process.exit(1);
}

// Load services
const serviceRegistry = await loadServices();

// Set service registry for function engine
setServiceRegistry(serviceRegistry);

// Load functions
await loadFunctions();

// Initialize plugin registry (non-fatal in test/CI environments)
let pluginRegistry = null;
try {
  pluginRegistry = await initializePluginRegistry();
  console.log('✓ Plugin registry initialized');
} catch (err) {
  console.warn('⚠️ Plugin registry initialization failed (non-fatal):', err.message);
  // Create empty registry for graceful degradation
  pluginRegistry = { plugins: new Map(), getContainers: () => [] };
}

// Initialize compute runtime
const { FunctionRuntime } = await import('./compute/FunctionRuntime.js');
const { TriggerManager } = await import('./compute/TriggerManager.js');
const functionRuntime = new FunctionRuntime({
  functionsPath: './functions',
  sandboxPath: './data/sandbox'
});
await functionRuntime.initialize();

const triggerManager = new TriggerManager(functionRuntime);
console.log('✓ Compute runtime initialized');

// Register static file serving for frontend (BEFORE API/proxy routes)
try {
  const { existsSync } = await import('fs');
  const { join } = await import('path');
  const { fileURLToPath } = await import('url');
  const { dirname } = await import('path');
  
  // Backend runs from backend/src/ directory, so repo root is two levels up
  const backendSrcDir = dirname(fileURLToPath(import.meta.url));
  const backendDir = dirname(backendSrcDir); // backend/
  const repoRoot = dirname(backendDir); // repo root
  const frontendDist = join(repoRoot, 'frontend', 'dist');
  
  console.log('Checking frontend dist at:', frontendDist);
  
  if (existsSync(frontendDist)) {
    try {
      const staticModule = await import('@fastify/static');
      const staticPlugin = staticModule.default || staticModule;
      
      // Register static files
      await fastify.register(staticPlugin, {
        root: frontendDist,
        prefix: '/',
        index: ['index.html']
      });
      
      // Explicit routes for dashboard and root to serve index.html
      fastify.get('/dashboard', async (request, reply) => {
        return reply.sendFile('index.html', frontendDist);
      });
      
      fastify.get('/', async (request, reply) => {
        return reply.sendFile('index.html', frontendDist);
      });
      
      // SPA fallback for all non-API routes
      fastify.setNotFoundHandler(async (request, reply) => {
        if (request.url.startsWith('/api/')) {
          return reply.code(404).send({ error: 'Not found' });
        }
        // Serve index.html for SPA routes
        const indexPath = join(frontendDist, 'index.html');
        if (existsSync(indexPath)) {
          return reply.sendFile('index.html', frontendDist);
        }
        return reply.code(404).send({ error: 'Frontend not built' });
      });
      
      console.log('✓ Frontend static files registered from:', frontendDist);
    } catch (staticErr) {
      console.warn('⚠️ @fastify/static registration failed:', staticErr.message);
      console.warn('   Stack:', staticErr.stack);
    }
  } else {
    console.log('⚠️ Frontend dist not found at:', frontendDist);
    console.log('   Build frontend with: cd frontend && pnpm build');
  }
} catch (err) {
  console.warn('Failed to register static files:', err.message);
  console.warn('   Stack:', err.stack);
}

// Register core API routes (includes proxy routes - must come AFTER static)
try {
  await registerRoutes(fastify, serviceRegistry, functionRuntime, triggerManager);
  console.log('✓ API routes registered');
} catch (err) {
  console.error('✗ Failed to register API routes:', err);
  throw err;
}

// Register inference routes
try {
  const { registerInferenceRoutes } = await import('./api/inference-routes.js');
  await registerInferenceRoutes(fastify);
  console.log('✓ Inference routes registered');
} catch (err) {
  console.warn('Failed to register inference routes:', err.message);
}

// Register job routes
try {
  const { registerJobRoutes } = await import('./api/job-routes.js');
  registerJobRoutes(fastify);
  console.log('✓ Job routes registered');
} catch (err) {
  console.warn('Failed to register job routes:', err.message);
}

// Register feature routes
try {
  const { registerFeatureRoutes } = await import('./api/feature-routes.js');
  registerFeatureRoutes(fastify);
  console.log('✓ Feature routes registered');
} catch (err) {
  console.warn('Failed to register feature routes:', err.message);
}

// Register compliance routes
try {
  const { registerRetentionRoutes } = await import('./api/retention-routes.js');
  const { registerErasureRoutes } = await import('./api/erasure-routes.js');
  registerRetentionRoutes(fastify);
  registerErasureRoutes(fastify);
  console.log('✓ Compliance routes registered');
} catch (err) {
  console.warn('Failed to register compliance routes:', err.message);
}

// Register notebook routes
try {
  const { registerNotebookRoutes } = await import('./api/notebook-routes.js');
  registerNotebookRoutes(fastify);
  console.log('✓ Notebook routes registered');
} catch (err) {
  console.warn('Failed to register notebook routes:', err.message);
}

// Register tenant routes (Phase 61)
try {
  const { registerTenantRoutes } = await import('./api/tenant-routes.js');
  registerTenantRoutes(fastify);
  console.log('✓ Tenant routes registered');
} catch (err) {
  console.warn('Failed to register tenant routes:', err.message);
}

// Register HA routes (Phase 62)
try {
  const { registerHARoutes } = await import('./api/ha-routes.js');
  registerHARoutes(fastify);
  console.log('✓ HA routes registered');
} catch (err) {
  console.warn('Failed to register HA routes:', err.message);
}

// Register performance routes (Phase 63)
try {
  const { registerPerformanceRoutes } = await import('./api/performance-routes.js');
  registerPerformanceRoutes(fastify);
  console.log('✓ Performance routes registered');
} catch (err) {
  console.warn('Failed to register performance routes:', err.message);
}

// Register security routes (Phase 64)
try {
  const { registerSecurityRoutes } = await import('./api/security-routes.js');
  registerSecurityRoutes(fastify);
  console.log('✓ Security routes registered');
} catch (err) {
  console.warn('Failed to register security routes:', err.message);
}

// Register backup routes (Phase 65)
try {
  const { registerBackupRoutes } = await import('./api/backup-routes.js');
  registerBackupRoutes(fastify);
  console.log('✓ Backup routes registered');
} catch (err) {
  console.warn('Failed to register backup routes:', err.message);
}

// Register observability routes (Phase 67)
try {
  const { registerObservabilityRoutes } = await import('./api/observability-routes.js');
  registerObservabilityRoutes(fastify);
  console.log('✓ Observability routes registered');
} catch (err) {
  console.warn('Failed to register observability routes:', err.message);
}

// Register beta routes (Phase 68)
try {
  const { registerBetaRoutes } = await import('./api/beta-routes.js');
  registerBetaRoutes(fastify);
  console.log('✓ Beta routes registered');
} catch (err) {
  console.warn('Failed to register beta routes:', err.message);
}

// Register SSO routes (Phase 69)
try {
  const { registerSSORoutes } = await import('./api/sso-routes.js');
  registerSSORoutes(fastify);
  console.log('✓ SSO routes registered');
} catch (err) {
  console.warn('Failed to register SSO routes:', err.message);
}

// Register compliance certification routes (Phase 70)
try {
  const { registerComplianceCertRoutes } = await import('./api/compliance-cert-routes.js');
  registerComplianceCertRoutes(fastify);
  console.log('✓ Compliance certification routes registered');
} catch (err) {
  console.warn('Failed to register compliance cert routes:', err.message);
}

// Register region routes (Phase 71)
try {
  const { registerRegionRoutes } = await import('./api/region-routes.js');
  registerRegionRoutes(fastify);
  console.log('✓ Region routes registered');
} catch (err) {
  console.warn('Failed to register region routes:', err.message);
}

// Register marketplace routes (Phase 72)
try {
  const { registerMarketplaceRoutes } = await import('./api/marketplace-routes.js');
  registerMarketplaceRoutes(fastify);
  console.log('✓ Marketplace routes registered');
} catch (err) {
  console.warn('Failed to register marketplace routes:', err.message);
}

// Register OEM routes (Phase 73)
try {
  const { registerOEMRoutes } = await import('./api/oem-routes.js');
  registerOEMRoutes(fastify);
  console.log('✓ OEM routes registered');
} catch (err) {
  console.warn('Failed to register OEM routes:', err.message);
}

// Register reporting routes (Phase 74)
try {
  const { registerReportingRoutes } = await import('./api/reporting-routes.js');
  registerReportingRoutes(fastify);
  console.log('✓ Reporting routes registered');
} catch (err) {
  console.warn('Failed to register reporting routes:', err.message);
}

// Register developer portal routes (Phase 75)
try {
  const { registerDeveloperPortalRoutes } = await import('./api/developer-portal-routes.js');
  registerDeveloperPortalRoutes(fastify);
  console.log('✓ Developer portal routes registered');
} catch (err) {
  console.warn('Failed to register developer portal routes:', err.message);
}

// Register GA routes (Phase 76)
try {
  const { registerGARoutes } = await import('./api/ga-routes.js');
  registerGARoutes(fastify);
  console.log('✓ GA routes registered');
} catch (err) {
  console.warn('Failed to register GA routes:', err.message);
}

// Register vertical routes (Phases 77-79)
try {
  const { registerVerticalRoutes } = await import('./api/vertical-routes.js');
  registerVerticalRoutes(fastify);
  console.log('✓ Vertical routes registered');
} catch (err) {
  console.warn('Failed to register vertical routes:', err.message);
}

// Register edge & IoT routes (Phases 82-83)
try {
  const { registerEdgeIoTRoutes } = await import('./api/edge-iot-routes.js');
  registerEdgeIoTRoutes(fastify);
  console.log('✓ Edge & IoT routes registered');
} catch (err) {
  console.warn('Failed to register edge & IoT routes:', err.message);
}

// Register integration routes (Phase 84)
try {
  const { registerIntegrationRoutes } = await import('./api/integration-routes.js');
  registerIntegrationRoutes(fastify);
  console.log('✓ Integration routes registered');
} catch (err) {
  console.warn('Failed to register integration routes:', err.message);
}

// Register ML routes (Phases 85-88)
try {
  const { registerMLRoutes } = await import('./api/ml-routes.js');
  registerMLRoutes(fastify);
  console.log('✓ ML routes registered');
} catch (err) {
  console.warn('Failed to register ML routes:', err.message);
}

// Register pipeline routes (Phase 89)
try {
  const { registerPipelineRoutes } = await import('./api/pipeline-routes.js');
  registerPipelineRoutes(fastify);
  console.log('✓ Pipeline routes registered');
} catch (err) {
  console.warn('Failed to register pipeline routes:', err.message);
}

// Register workflow routes (Phase 91)
try {
  const { registerWorkflowRoutes } = await import('./api/workflow-routes.js');
  registerWorkflowRoutes(fastify);
  console.log('✓ Workflow routes registered');
} catch (err) {
  console.warn('Failed to register workflow routes:', err.message);
}

// Register quantum crypto routes (Phase 92)
try {
  const { registerQuantumCryptoRoutes } = await import('./api/quantum-crypto-routes.js');
  registerQuantumCryptoRoutes(fastify);
  console.log('✓ Quantum crypto routes registered');
} catch (err) {
  console.warn('Failed to register quantum crypto routes:', err.message);
}

// Register blockchain routes (Phase 93)
try {
  const { registerBlockchainRoutes } = await import('./api/blockchain-routes.js');
  registerBlockchainRoutes(fastify);
  console.log('✓ Blockchain routes registered');
} catch (err) {
  console.warn('Failed to register blockchain routes:', err.message);
}

// Register AI assistant routes (Phase 94)
try {
  const { registerAIAssistantRoutes } = await import('./api/ai-assistant-routes.js');
  registerAIAssistantRoutes(fastify);
  console.log('✓ AI assistant routes registered');
} catch (err) {
  console.warn('Failed to register AI assistant routes:', err.message);
}

// Register visualization routes (Phase 95)
try {
  const { registerVisualizationRoutes } = await import('./api/visualization-routes.js');
  registerVisualizationRoutes(fastify);
  console.log('✓ Visualization routes registered');
} catch (err) {
  console.warn('Failed to register visualization routes:', err.message);
}

// Register security AI routes (Phase 96)
try {
  const { registerSecurityAIRoutes } = await import('./api/security-ai-routes.js');
  registerSecurityAIRoutes(fastify);
  console.log('✓ Security AI routes registered');
} catch (err) {
  console.warn('Failed to register security AI routes:', err.message);
}

// Register sustainability routes (Phase 97)
try {
  const { registerSustainabilityRoutes } = await import('./api/sustainability-routes.js');
  registerSustainabilityRoutes(fastify);
  console.log('✓ Sustainability routes registered');
} catch (err) {
  console.warn('Failed to register sustainability routes:', err.message);
}

// Register CDN routes (Phase 98)
try {
  const { registerCDNRoutes } = await import('./api/cdn-routes.js');
  registerCDNRoutes(fastify);
  console.log('✓ CDN routes registered');
} catch (err) {
  console.warn('Failed to register CDN routes:', err.message);
}

// Register collaboration routes (Phase 99)
try {
  const { registerCollaborationRoutes } = await import('./api/collaboration-routes.js');
  registerCollaborationRoutes(fastify);
  console.log('✓ Collaboration routes registered');
} catch (err) {
  console.warn('Failed to register collaboration routes:', err.message);
}

// Register Vision 2030 routes (Phase 100)
try {
  const { registerVision2030Routes } = await import('./api/vision2030-routes.js');
  registerVision2030Routes(fastify);
  console.log('✓ Vision 2030 routes registered');
} catch (err) {
  console.warn('Failed to register Vision 2030 routes:', err.message);
}

// Register GraphQL routes (Phase 90)
try {
  const { registerGraphQLRoutes } = await import('./api/graphql-routes.js');
  registerGraphQLRoutes(fastify);
  console.log('✓ GraphQL routes registered');
} catch (err) {
  console.warn('Failed to register GraphQL routes:', err.message);
}

// Register service-specific routes
registerServiceRoutes(fastify);

// Register plugin routes
registerPluginRoutes(fastify, pluginRegistry);

// Register secrets routes
try {
  const { registerSecretsRoutes } = await import('./secrets/secretsRoutes.js');
  registerSecretsRoutes(fastify);
  console.log('✓ Secrets routes registered');
} catch (err) {
  console.warn('Failed to register secrets routes:', err.message);
}

// Initialize container runtime
let containerManager = null;
try {
  const { getContainerManager } = await import('./containerRuntime/containerManager.js');
  containerManager = getContainerManager();
  await containerManager.initialize();
  console.log('✓ Container runtime initialized');
  
  // Register containers from plugins (after plugin registry is initialized)
  if (pluginRegistry) {
    const pluginContainers = pluginRegistry.getContainers();
    for (const containerDef of pluginContainers) {
      try {
        await containerManager.createContainer({
          name: containerDef.name,
          image: containerDef.image,
          command: containerDef.command,
          env: containerDef.env,
          workingDir: containerDef.workingDir,
          tenant: 'default',
          resourceLimits: containerDef.resourceLimits
        });
        console.log(`✓ Registered container from plugin: ${containerDef.name}`);
      } catch (err) {
        console.warn(`Failed to register container ${containerDef.name} from plugin:`, err.message);
      }
    }
  }
} catch (err) {
  console.warn('Failed to initialize container runtime:', err.message);
}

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

// Initialize secrets service and KMS
try {
  const { getSecretsService } = await import('./secrets/SecretsService.js');
  const { getRotationScheduler } = await import('./secrets/RotationScheduler.js');
  const { getEphemeralTokenManager } = await import('./secrets/EphemeralTokenManager.js');
  const { getKMSAdapter } = await import('./secrets/KMSAdapter.js');
  
  const secretsService = getSecretsService();
  const rotationScheduler = getRotationScheduler();
  const tokenManager = getEphemeralTokenManager();
  const kmsAdapter = getKMSAdapter();
  
  await secretsService.initialize();
  await rotationScheduler.initialize();
  await tokenManager.initialize();
  await kmsAdapter.initialize();
  
  // Start rotation scheduler
  rotationScheduler.start(60000); // Check every minute
  
  console.log('✓ Secrets service and KMS initialized');
} catch (err) {
  console.warn('Failed to initialize secrets service:', err.message);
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
    const port = process.env.PORT || 3001;
    const host = process.env.HOST || '0.0.0.0';
    
    await fastify.listen({ port, host });
    console.log(`🚀 Backend server running on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
    console.log(`✓ Health check available at http://localhost:${port}/health`);
    
    // Signal readiness for process managers
    if (process.send) {
      process.send('ready');
    }
  } catch (err) {
    console.error('❌ Failed to start server:', err.message);
    console.error(err.stack);
    fastify.log.error(err);
    process.exit(1);
  }
};

// Handle unhandled errors gracefully
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

start();

