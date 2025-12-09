/**
 * Telemetry Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { logger } from '../utils/logger.js';
import { getOfflineTelemetryCollector } from '../../telemetry/offlineCollector.js';

export function registerTelemetryCommands(program) {
  const telemetryCmd = program
    .command('telemetry')
    .description('Telemetry collection and management');

  // Flush telemetry
  telemetryCmd
    .command('flush')
    .description('Flush buffered telemetry to server')
    .option('-b, --batch-size <size>', 'Batch size for upload', '100')
    .option('--force', 'Force upload even if offline')
    .action(async (options) => {
      try {
        logger.info('Flushing telemetry buffer...');

        const collector = getOfflineTelemetryCollector();
        await collector.initialize();

        const stats = collector.getStats();
        console.log(chalk.blue('\n📊 Telemetry Buffer Status\n'));
        console.log(`  Pending upload: ${stats.pendingUpload}`);
        console.log(`  Buffer size: ${stats.bufferSize}`);
        console.log(`  Archived: ${stats.archivedCount}`);
        console.log('');

        if (stats.pendingUpload === 0) {
          logger.info('No telemetry records to upload');
          process.exit(0);
        }

        const result = await collector.flush({
          batchSize: parseInt(options.batchSize) || 100
        });

        console.log(chalk.green('\n✓ Telemetry flush completed\n'));
        console.log(`  Uploaded: ${result.uploaded}`);
        console.log(`  Failed: ${result.failed}`);
        console.log(`  Total: ${result.total}`);

        // Show updated stats
        const newStats = collector.getStats();
        console.log(chalk.blue('\n📊 Updated Status\n'));
        console.log(`  Pending upload: ${newStats.pendingUpload}`);
        console.log(`  Buffer size: ${newStats.bufferSize}`);

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error flushing telemetry: ${err.message}`);
        process.exit(1);
      }
    });

  // Collect telemetry
  telemetryCmd
    .command('collect <data>')
    .description('Collect telemetry data')
    .option('-s, --source <source>', 'Telemetry source', 'cli')
    .option('-v, --version <version>', 'Version', '1.0.0')
    .action(async (data, options) => {
      try {
        let telemetryData;
        try {
          telemetryData = JSON.parse(data);
        } catch {
          telemetryData = { message: data };
        }

        const collector = getOfflineTelemetryCollector();
        await collector.initialize();

        const recordId = await collector.collect(telemetryData, {
          source: options.source,
          version: options.version
        });

        logger.success(`✓ Telemetry collected: ${recordId}`);
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error collecting telemetry: ${err.message}`);
        process.exit(1);
      }
    });

  // Get stats
  telemetryCmd
    .command('stats')
    .description('Show telemetry statistics')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const collector = getOfflineTelemetryCollector();
        await collector.initialize();

        const stats = collector.getStats();

        if (options.json) {
          console.log(JSON.stringify(stats, null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n📊 Telemetry Statistics\n'));
        console.log(`  Buffer size: ${stats.bufferSize}`);
        console.log(`  Pending upload: ${stats.pendingUpload}`);
        console.log(`  Uploaded: ${stats.uploadedCount}`);
        console.log(`  Archived: ${stats.archivedCount}`);
        console.log(`  Max buffer size: ${(stats.maxBufferSize / 1024 / 1024).toFixed(2)}MB`);
        console.log(`  Max items: ${stats.maxItems}`);
        console.log(`  Retention: ${stats.retentionDays} days`);

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error getting stats: ${err.message}`);
        process.exit(1);
      }
    });
}

