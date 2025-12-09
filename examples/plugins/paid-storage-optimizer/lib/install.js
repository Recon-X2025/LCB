/**
 * Storage Optimizer Pro - Install Hook
 */

export async function install(context) {
  const { kv, logger } = context;
  
  logger.info('Installing Storage Optimizer Pro...');
  
  // Create default configuration
  await kv.put('optimizer-config', 'settings', {
    enabled: true,
    compressionLevel: 6,
    autoOptimize: true,
    schedule: 'daily'
  });
  
  // Initialize statistics
  await kv.put('optimizer-config', 'stats', {
    totalOptimized: 0,
    totalSavings: 0,
    installedAt: new Date().toISOString()
  });
  
  logger.info('Storage Optimizer Pro installed successfully');
}

