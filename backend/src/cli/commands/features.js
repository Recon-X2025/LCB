/**
 * Feature Store Commands
 * CLI commands for managing features
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { logger } from '../utils/logger.js';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';

export function registerFeatureCommands(program) {
  const featureCmd = program
    .command('feature')
    .alias('features')
    .description('Manage feature store');
  
  // Put feature
  featureCmd
    .command('put <key>')
    .description('Create or update a feature')
    .option('-v, --value <value>', 'Feature value (JSON string)')
    .option('-f, --file <file>', 'Feature value file (JSON)')
    .option('-m, --metadata <metadata>', 'Metadata (JSON string)')
    .option('-j, --json', 'Output as JSON')
    .action(async (key, options) => {
      try {
        const { getFeatureStore } = await import('../../features/FeatureStore.js');
        const featureStore = getFeatureStore();
        await featureStore.initialize();
        
        let value;
        if (options.file) {
          if (!existsSync(options.file)) {
            logger.error(`✗ File not found: ${options.file}`);
            process.exit(1);
          }
          const content = await readFile(options.file, 'utf-8');
          value = JSON.parse(content);
        } else if (options.value) {
          value = JSON.parse(options.value);
        } else {
          logger.error('✗ Either --value or --file must be provided');
          process.exit(1);
        }
        
        let metadata = {};
        if (options.metadata) {
          metadata = JSON.parse(options.metadata);
        }
        
        const feature = await featureStore.putFeature(key, value, metadata);
        
        if (options.json) {
          console.log(JSON.stringify(feature, null, 2));
        } else {
          logger.success(`✓ Feature ${key} created/updated`);
          console.log(chalk.blue('\nFeature:'));
          console.log(chalk.gray(`  Key: ${feature.key}`));
          console.log(chalk.gray(`  Version: ${feature.version}`));
          console.log(chalk.gray(`  Updated: ${feature.metadata.updatedAt}`));
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Get feature
  featureCmd
    .command('get <key>')
    .description('Get a feature')
    .option('-h, --history', 'Include version history')
    .option('-j, --json', 'Output as JSON')
    .action(async (key, options) => {
      try {
        const { getFeatureStore } = await import('../../features/FeatureStore.js');
        const featureStore = getFeatureStore();
        await featureStore.initialize();
        
        const feature = await featureStore.getFeature(key, options.history);
        
        if (!feature) {
          logger.error(`✗ Feature ${key} not found`);
          process.exit(1);
        }
        
        if (options.json) {
          console.log(JSON.stringify(feature, null, 2));
        } else {
          console.log(chalk.blue(`\nFeature: ${key}\n`));
          console.log(chalk.bold('Version:'), feature.version);
          console.log(chalk.bold('Value:'), JSON.stringify(feature.value, null, 2));
          console.log(chalk.bold('Updated:'), feature.metadata.updatedAt);
          
          if (options.history && feature.history) {
            console.log(chalk.blue('\nHistory:'));
            for (const version of feature.history) {
              console.log(chalk.gray(`  v${version.version}: ${version.timestamp}`));
            }
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // List features
  featureCmd
    .command('list')
    .description('List features')
    .option('-p, --prefix <prefix>', 'Key prefix filter')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const { getFeatureStore } = await import('../../features/FeatureStore.js');
        const featureStore = getFeatureStore();
        await featureStore.initialize();
        
        const features = await featureStore.listFeatures(options.prefix || '');
        
        if (options.json) {
          console.log(JSON.stringify(features, null, 2));
        } else {
          console.log(chalk.blue(`\nFeatures (${features.length})\n`));
          
          if (features.length === 0) {
            console.log(chalk.gray('  No features found'));
          } else {
            for (const feature of features) {
              console.log(`  ${feature.key}: v${feature.version}`);
            }
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Delete feature
  featureCmd
    .command('delete <key>')
    .description('Delete a feature')
    .action(async (key) => {
      try {
        const { getFeatureStore } = await import('../../features/FeatureStore.js');
        const featureStore = getFeatureStore();
        await featureStore.initialize();
        
        await featureStore.deleteFeature(key);
        logger.success(`✓ Feature ${key} deleted`);
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Verify feature
  featureCmd
    .command('verify <key>')
    .description('Verify feature integrity')
    .option('-j, --json', 'Output as JSON')
    .action(async (key, options) => {
      try {
        const { getFeatureStore } = await import('../../features/FeatureStore.js');
        const featureStore = getFeatureStore();
        await featureStore.initialize();
        
        const verification = await featureStore.verifyFeature(key);
        
        if (options.json) {
          console.log(JSON.stringify(verification, null, 2));
        } else {
          if (verification.valid) {
            logger.success(`✓ Feature ${key} is valid`);
          } else {
            logger.error(`✗ Feature ${key} is invalid: ${verification.error}`);
            process.exit(1);
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Get statistics
  featureCmd
    .command('stats')
    .description('Get feature store statistics')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const { getFeatureStore } = await import('../../features/FeatureStore.js');
        const featureStore = getFeatureStore();
        await featureStore.initialize();
        
        const stats = await featureStore.getStatistics();
        
        if (options.json) {
          console.log(JSON.stringify(stats, null, 2));
        } else {
          console.log(chalk.blue('\nFeature Store Statistics\n'));
          console.log(chalk.bold('Total Features:'), stats.totalFeatures);
          console.log(chalk.bold('Total Versions:'), stats.totalVersions);
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
}

