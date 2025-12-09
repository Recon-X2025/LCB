#!/usr/bin/env node

/**
 * Local Cloud in a Box CLI
 * Comprehensive command-line interface
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { registerServiceCommands } from './commands/services.js';
import { registerClusterCommands } from './commands/cluster.js';
import { registerPluginCommands } from './commands/plugins.js';
import { registerSnapshotCommands } from './commands/snapshots.js';
import { registerBackupCommands } from './commands/backup.js';
import { registerAuditCommands } from './commands/audit.js';
import { registerCryptoCommands } from './commands/crypto.js';
import { registerSecretCommands } from './commands/secrets.js';
import { registerSupportCommands } from './commands/support.js';
import { registerLicenseCommands } from './commands/license.js';
import { registerBenchmarkCommands } from './commands/benchmark.js';
import { registerRegionCommands } from './commands/region.js';
import { registerFederationCommands } from './commands/federation.js';
import { registerS3Commands } from './commands/s3.js';
import { registerMeshCommands } from './commands/mesh.js';
import { registerSearchCommands } from './commands/search.js';
import { registerAnalyticsCommands } from './commands/analytics.js';
import { registerEdgeCommands } from './commands/edge.js';
import { registerUpdateCommands } from './commands/update.js';
import { registerTelemetryCommands } from './commands/telemetry.js';
import { registerProvisionCommands } from './commands/provision.js';
import { registerModelCommands } from './commands/models.js';
import { registerFeatureCommands } from './commands/features.js';
import { registerComplianceCommands } from './commands/compliance.js';
import { registerNotebookCommands } from './commands/notebook.js';
import { registerTenantCommands } from './commands/tenants.js';
import { registerHACommands } from './commands/ha.js';
import { registerPerformanceCommands } from './commands/performance.js';
import { registerBackupCommands } from './commands/backup.js';
import { registerSecurityCommands } from './commands/security.js';
import { registerObservabilityCommands } from './commands/observability.js';
import { registerBetaCommands } from './commands/beta.js';
import { registerSSOCommands } from './commands/sso.js';
import { registerMarketplaceCommands } from './commands/marketplace.js';
import { registerMLCommands } from './commands/ml.js';

const program = new Command();

program
  .name('localcloud')
  .description('Local Cloud in a Box - Command Line Interface')
  .version('1.0.0');

// Register all command groups
registerServiceCommands(program);
registerClusterCommands(program);
registerPluginCommands(program);
registerSnapshotCommands(program);
registerBackupCommands(program);
registerAuditCommands(program);
registerCryptoCommands(program);
registerSecretCommands(program);
registerSupportCommands(program);
registerLicenseCommands(program);
registerBenchmarkCommands(program);
registerRegionCommands(program);
registerFederationCommands(program);
registerS3Commands(program);
registerMeshCommands(program);
registerSearchCommands(program);
registerAnalyticsCommands(program);
registerEdgeCommands(program);
registerUpdateCommands(program);
registerTelemetryCommands(program);
registerProvisionCommands(program);
registerModelCommands(program);
registerFeatureCommands(program);
registerComplianceCommands(program);
registerNotebookCommands(program);
registerTenantCommands(program);
registerHACommands(program);
registerPerformanceCommands(program);
registerBackupCommands(program);
registerSecurityCommands(program);
registerObservabilityCommands(program);
registerBetaCommands(program);
registerSSOCommands(program);
registerMarketplaceCommands(program);
registerMLCommands(program);

// Global error handler
program.exitOverride();

// Parse arguments
program.parse(process.argv);

// If no command provided, show help
if (!process.argv.slice(2).length) {
  program.outputHelp();
  process.exit(0);
}
