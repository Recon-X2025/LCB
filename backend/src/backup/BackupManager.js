/**
 * Internal V1 backup manager.
 *
 * Backups include the shared StorageManager namespace and file-storage content.
 * Replication and scheduled backup execution are intentionally deferred.
 */
import { EventEmitter } from 'events';
import { createHash, randomBytes } from 'crypto';
import { cp, mkdir, readFile, rename, rm, stat, readdir } from 'fs/promises';
import { existsSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getSnapshotManager } from '../core/storage/SnapshotManager.js';

const moduleDir = dirname(fileURLToPath(import.meta.url));
const DEFAULT_FILES_PATH = process.env.LCB_FILES_PATH
  ? resolve(process.env.LCB_FILES_PATH)
  : resolve(moduleDir, '../../../data/files');
const SNAPSHOT_ID_PATTERN = /^snapshot-\d+-[a-f0-9]{8}$/;
const PRESERVED_PREFIXES = ['backup:'];

async function directorySize(directory) {
  if (!existsSync(directory)) {
    return 0;
  }

  let total = 0;
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      total += await directorySize(path);
    } else if (entry.isFile()) {
      total += (await stat(path)).size;
    }
  }
  return total;
}

async function directoryChecksum(directory) {
  if (!existsSync(directory)) {
    return null;
  }

  const hash = createHash('sha256');
  async function walk(current, relative = '') {
    const entries = await readdir(current, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const fullPath = join(current, entry.name);
      const relativePath = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        hash.update(`dir:${relativePath}\n`);
        await walk(fullPath, relativePath);
      } else if (entry.isFile()) {
        hash.update(`file:${relativePath}\\n`);
        hash.update(await readFile(fullPath));
      }
    }
  }

  await walk(directory);
  return hash.digest('hex');
}

async function replaceDirectory(source, target) {
  const parent = dirname(target);
  const suffix = `${process.pid}-${Date.now()}-${randomBytes(3).toString('hex')}`;
  const staged = `${target}.restore-${suffix}`;
  const previous = `${target}.previous-${suffix}`;
  let movedPrevious = false;

  await mkdir(parent, { recursive: true });
  await rm(staged, { recursive: true, force: true });
  await cp(source, staged, { recursive: true, force: true });

  try {
    if (existsSync(target)) {
      await rename(target, previous);
      movedPrevious = true;
    }
    await rename(staged, target);
    if (movedPrevious) {
      await rm(previous, { recursive: true, force: true }).catch((err) => {
        console.warn('Could not remove pre-restore files directory:', err.message);
      });
    }
  } catch (err) {
    if (movedPrevious && !existsSync(target) && existsSync(previous)) {
      await rename(previous, target);
    }
    await rm(staged, { recursive: true, force: true });
    throw err;
  }
}

export class BackupManager extends EventEmitter {
  constructor({
    storageManager = getStorageManager(),
    snapshotManager = getSnapshotManager(),
    filesPath = DEFAULT_FILES_PATH
  } = {}) {
    super();
    this.storageManager = storageManager;
    this.snapshotManager = snapshotManager;
    this.filesPath = filesPath;
    this.backups = new Map();
    this.initialized = false;
  }

  async initialize() {
    if (this.initialized) return;

    await this.storageManager.initialize();
    await this.snapshotManager.initialize();
    await this.loadBackups();
    this.initialized = true;
    console.log('✓ Backup manager initialized');
  }

  async loadBackups() {
    const backupKeys = await this.storageManager.list('backup:');
    for (const key of backupKeys) {
      const backup = await this.storageManager.get(key);
      if (backup?.id) {
        this.backups.set(backup.id, backup);
      }
    }
  }

  async createBackup(options = {}) {
    const {
      name,
      description = '',
      type = 'full'
    } = options;

    if (type !== 'full') {
      throw new Error('Only full backups are supported in Internal V1');
    }

    const backup = {
      id: `backup-${Date.now()}-${randomBytes(4).toString('hex')}`,
      name: name || `Backup ${new Date().toISOString()}`,
      description,
      type: 'full',
      status: 'creating',
      createdAt: new Date().toISOString(),
      completedAt: null,
      size: 0,
      location: null,
      snapshotId: null,
      filesIncluded: false,
      filesChecksum: null
    };

    this.backups.set(backup.id, backup);
    await this.storageManager.put(`backup:${backup.id}`, backup);

    try {
      const snapshot = await this.snapshotManager.createSnapshot('', {
        name: backup.name,
        description: backup.description,
        excludePrefixes: PRESERVED_PREFIXES
      });
      if (!snapshot?.id || !SNAPSHOT_ID_PATTERN.test(snapshot.id)) {
        throw new Error('Snapshot manager returned an invalid snapshot identifier');
      }

      backup.snapshotId = snapshot.id;
      backup.location = snapshot.id;
      const snapshotDirectory = resolve(this.snapshotManager.snapshotsPath, snapshot.id);
      if (existsSync(this.filesPath)) {
        await cp(this.filesPath, join(snapshotDirectory, 'files'), {
          recursive: true,
          force: true
        });
        backup.filesIncluded = true;
        backup.filesChecksum = await directoryChecksum(join(snapshotDirectory, 'files'));
      }

      backup.size = await directorySize(snapshotDirectory);
      backup.status = 'completed';
      backup.completedAt = new Date().toISOString();

      await this.storageManager.put(`backup:${backup.id}`, backup);
      this.emit('backup:created', backup);
      return backup;
    } catch (err) {
      backup.status = 'failed';
      backup.error = err.message;
      await this.storageManager.put(`backup:${backup.id}`, backup);
      if (backup.snapshotId && this.snapshotManager.deleteSnapshot) {
        await this.snapshotManager.deleteSnapshot(backup.snapshotId).catch(() => {});
      }
      throw err;
    }
  }

  async verifyBackup(backupId) {
    const backup = this.backups.get(backupId) || await this.storageManager.get(`backup:${backupId}`);
    if (!backup) {
      throw new Error(`Backup ${backupId} not found`);
    }
    if (backup.status !== 'completed' || !SNAPSHOT_ID_PATTERN.test(backup.snapshotId || '')) {
      throw new Error(`Backup ${backupId} is not a valid completed backup`);
    }

    const storage = await this.snapshotManager.verifySnapshot(backup.snapshotId);
    let files = { included: false, valid: true };
    if (backup.filesIncluded) {
      const filesPath = join(resolve(this.snapshotManager.snapshotsPath, backup.snapshotId), 'files');
      const actualChecksum = await directoryChecksum(filesPath);
      files = {
        included: true,
        valid: Boolean(actualChecksum) && actualChecksum === backup.filesChecksum,
        expectedChecksum: backup.filesChecksum,
        actualChecksum
      };
    }

    return {
      success: storage.valid && files.valid,
      backupId,
      storage,
      files
    };
  }

  async restoreBackup(backupId, options = {}) {
    const backup = this.backups.get(backupId) || await this.storageManager.get(`backup:${backupId}`);
    if (!backup) {
      throw new Error(`Backup ${backupId} not found`);
    }
    if (backup.status !== 'completed' || !SNAPSHOT_ID_PATTERN.test(backup.snapshotId || '')) {
      throw new Error(`Backup ${backupId} is not a valid completed backup`);
    }

    const verification = await this.verifyBackup(backupId);
    if (!verification.success) {
      throw new Error('Backup verification failed; restore was not started');
    }

    const snapshotDirectory = resolve(this.snapshotManager.snapshotsPath, backup.snapshotId);
    const filesSnapshotPath = join(snapshotDirectory, 'files');
    const startedAt = Date.now();

    const storageRestore = await this.snapshotManager.restoreSnapshot(backup.snapshotId, {
      overwrite: options.overwrite !== false,
      replaceNamespace: options.replaceNamespace !== false,
      excludePrefixes: PRESERVED_PREFIXES
    });

    if (storageRestore.errors > 0) {
      return {
        success: false,
        message: 'Storage restore completed with errors',
        storage: storageRestore,
        filesRestored: false
      };
    }

    let filesRestored = false;
    if (backup.filesIncluded) {
      if (!existsSync(filesSnapshotPath)) {
        throw new Error('Backup is missing its file-storage payload');
      }
      await replaceDirectory(filesSnapshotPath, this.filesPath);
      filesRestored = true;
    }

    const restoreDurationMs = Date.now() - startedAt;
    backup.lastRestoredAt = new Date().toISOString();
    backup.restoreDurationMs = restoreDurationMs;
    await this.storageManager.put(`backup:${backup.id}`, backup);
    this.backups.set(backup.id, backup);

    const result = {
      success: true,
      message: `Backup ${backupId} restored successfully`,
      restoreDurationMs,
      filesRestored,
      storage: storageRestore
    };
    this.emit('backup:restored', { backupId, backup, result });
    return result;
  }

  async listBackups(filters = {}) {
    let backups = Array.from(this.backups.values());
    if (filters.status) {
      backups = backups.filter((backup) => backup.status === filters.status);
    }
    if (filters.type) {
      backups = backups.filter((backup) => backup.type === filters.type);
    }
    return backups.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  async getRPO() {
    const completed = await this.listBackups({ status: 'completed' });
    if (completed.length === 0) {
      return { rpo: null, message: 'No backups available' };
    }

    const latest = completed[0];
    const rpoHours = (Date.now() - new Date(latest.completedAt).getTime()) / (1000 * 60 * 60);
    return {
      rpo: rpoHours,
      latestBackup: latest.id,
      latestBackupTime: latest.completedAt
    };
  }

  async getRTO() {
    const restored = Array.from(this.backups.values())
      .filter((backup) => Number.isFinite(backup.restoreDurationMs))
      .sort((a, b) => new Date(b.lastRestoredAt) - new Date(a.lastRestoredAt));

    if (restored.length === 0) {
      return { rto: null, measured: false, message: 'No restore duration has been measured yet' };
    }

    return {
      rto: restored[0].restoreDurationMs / (1000 * 60 * 60),
      measured: true,
      restoreDurationMs: restored[0].restoreDurationMs,
      latestRestoreTime: restored[0].lastRestoredAt
    };
  }
}

let backupManagerInstance = null;

export function getBackupManager() {
  if (!backupManagerInstance) {
    backupManagerInstance = new BackupManager();
  }
  return backupManagerInstance;
}
