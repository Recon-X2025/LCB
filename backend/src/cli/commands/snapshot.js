/**
 * Snapshot CLI Commands
 */

import chalk from 'chalk';
import { getSnapshotManager } from '../../core/storage/SnapshotManager.js';

export const snapshotCommands = {
  /**
   * Create snapshot
   */
  async create(namespace, options = {}) {
    try {
      const snapshotManager = getSnapshotManager();
      await snapshotManager.initialize();

      console.log(chalk.blue(`Creating snapshot for namespace: ${namespace}...`));

      const snapshot = await snapshotManager.createSnapshot(namespace, {
        name: options.name,
        description: options.description || ''
      });

      console.log(chalk.green('✓ Snapshot created successfully!'));
      console.log(chalk.gray(`  ID: ${snapshot.id}`));
      console.log(chalk.gray(`  Name: ${snapshot.name}`));
      console.log(chalk.gray(`  Namespace: ${snapshot.namespace}`));
      console.log(chalk.gray(`  Keys: ${snapshot.keyCount}`));
      console.log(chalk.gray(`  Size: ${(snapshot.size / 1024).toFixed(2)} KB`));
      console.log(chalk.gray(`  Created: ${snapshot.createdAt}`));
    } catch (err) {
      console.error(chalk.red(`✗ Error creating snapshot: ${err.message}`));
      process.exit(1);
    }
  },

  /**
   * List snapshots
   */
  async list(namespace = null) {
    try {
      const snapshotManager = getSnapshotManager();
      await snapshotManager.initialize();

      const snapshots = await snapshotManager.listSnapshots(namespace);

      if (snapshots.length === 0) {
        console.log(chalk.yellow('No snapshots found.'));
        return;
      }

      console.log(chalk.blue(`Found ${snapshots.length} snapshot(s):\n`));

      snapshots.forEach((snapshot, index) => {
        console.log(chalk.bold(`${index + 1}. ${snapshot.name}`));
        console.log(chalk.gray(`   ID: ${snapshot.id}`));
        console.log(chalk.gray(`   Namespace: ${snapshot.namespace}`));
        console.log(chalk.gray(`   Keys: ${snapshot.keyCount}`));
        console.log(chalk.gray(`   Size: ${(snapshot.size / 1024).toFixed(2)} KB`));
        console.log(chalk.gray(`   Created: ${snapshot.createdAt}`));
        if (snapshot.description) {
          console.log(chalk.gray(`   Description: ${snapshot.description}`));
        }
        console.log('');
      });
    } catch (err) {
      console.error(chalk.red(`✗ Error listing snapshots: ${err.message}`));
      process.exit(1);
    }
  },

  /**
   * Restore snapshot
   */
  async restore(snapshotId, options = {}) {
    try {
      const snapshotManager = getSnapshotManager();
      await snapshotManager.initialize();

      console.log(chalk.blue(`Restoring snapshot: ${snapshotId}...`));

      const result = await snapshotManager.restoreSnapshot(snapshotId, {
        namespace: options.namespace,
        overwrite: options.overwrite || false
      });

      console.log(chalk.green('✓ Snapshot restored successfully!'));
      console.log(chalk.gray(`  Namespace: ${result.namespace}`));
      console.log(chalk.gray(`  Restored: ${result.restored} keys`));
      console.log(chalk.gray(`  Skipped: ${result.skipped} keys`));
      if (result.errors > 0) {
        console.log(chalk.yellow(`  Errors: ${result.errors} keys`));
      }
    } catch (err) {
      console.error(chalk.red(`✗ Error restoring snapshot: ${err.message}`));
      process.exit(1);
    }
  },

  /**
   * Delete snapshot
   */
  async delete(snapshotId) {
    try {
      const snapshotManager = getSnapshotManager();
      await snapshotManager.initialize();

      console.log(chalk.blue(`Deleting snapshot: ${snapshotId}...`));

      const result = await snapshotManager.deleteSnapshot(snapshotId);

      console.log(chalk.green('✓ Snapshot deleted successfully!'));
    } catch (err) {
      console.error(chalk.red(`✗ Error deleting snapshot: ${err.message}`));
      process.exit(1);
    }
  }
};

