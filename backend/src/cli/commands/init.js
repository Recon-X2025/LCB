import { mkdir, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import chalk from 'chalk';

/**
 * Initialize the local cloud environment
 */
export async function initCommand() {
  console.log(chalk.blue('🚀 Initializing Local Cloud in a Box...\n'));

  const baseDir = process.cwd();
  const configPath = join(baseDir, 'config.json');
  const dataDir = join(baseDir, 'data');
  const functionsDir = join(baseDir, 'functions');
  const pluginsDir = join(baseDir, 'plugins');

  try {
    // Create data directory
    if (!existsSync(dataDir)) {
      await mkdir(dataDir, { recursive: true });
      console.log(chalk.green('✓ Created data directory'));
    } else {
      console.log(chalk.yellow('⚠ Data directory already exists'));
    }

    // Create functions directory
    if (!existsSync(functionsDir)) {
      await mkdir(functionsDir, { recursive: true });
      console.log(chalk.green('✓ Created functions directory'));
    }

    // Create plugins directory
    if (!existsSync(pluginsDir)) {
      await mkdir(pluginsDir, { recursive: true });
      console.log(chalk.green('✓ Created plugins directory'));
    }

    // Create config.json if it doesn't exist
    if (!existsSync(configPath)) {
      const defaultConfig = {
        storage: {
          engine: 'sqlite',
          options: {
            dbPath: './data/storage.db'
          }
        },
        cluster: {
          enabled: false,
          replicationFactor: 3,
          multicastPort: 8888,
          clusterPort: 8889
        },
        server: {
          port: 3001,
          host: '0.0.0.0'
        }
      };

      await writeFile(configPath, JSON.stringify(defaultConfig, null, 2), 'utf-8');
      console.log(chalk.green('✓ Created config.json'));
    } else {
      console.log(chalk.yellow('⚠ config.json already exists'));
    }

    // Create subdirectories
    const subdirs = [
      join(dataDir, 'sandbox'),
      join(dataDir, 'kv-storage'),
      join(dataDir, 'keystore')
    ];

    for (const dir of subdirs) {
      if (!existsSync(dir)) {
        await mkdir(dir, { recursive: true });
      }
    }

    console.log(chalk.green('\n✅ Local Cloud in a Box initialized successfully!'));
    console.log(chalk.blue('\nNext steps:'));
    console.log('  lcb start     - Start all services');
    console.log('  lcb status    - Check service status');
  } catch (err) {
    console.error(chalk.red(`\n✗ Error initializing: ${err.message}`));
    process.exit(1);
  }
}

