import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { BackupManager } from '../src/backup/BackupManager.js';

describe('BackupManager Internal V1', () => {
  let root;
  let filesPath;
  let snapshotsPath;
  let records;
  let storageManager;
  let snapshotManager;
  let manager;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'lcb-backup-v1-'));
    filesPath = join(root, 'data', 'files');
    snapshotsPath = join(root, 'data', 'snapshots');
    await mkdir(filesPath, { recursive: true });
    await writeFile(join(filesPath, 'report.txt'), 'important file content', 'utf-8');

    records = new Map();
    storageManager = {
      initialize: vi.fn(async () => {}),
      list: vi.fn(async (prefix = '') => [...records.keys()].filter((key) => key.startsWith(prefix))),
      get: vi.fn(async (key) => records.get(key) ?? null),
      put: vi.fn(async (key, value) => {
        records.set(key, JSON.parse(JSON.stringify(value)));
        return true;
      }),
      delete: vi.fn(async (key) => records.delete(key))
    };

    snapshotManager = {
      snapshotsPath,
      initialize: vi.fn(async () => {
        await mkdir(snapshotsPath, { recursive: true });
      }),
      createSnapshot: vi.fn(async () => {
        const id = 'snapshot-1795942879329-abcdef12';
        const directory = join(snapshotsPath, id);
        await mkdir(directory, { recursive: true });
        await writeFile(join(directory, 'snapshot.json'), '{}', 'utf-8');
        return { id, size: 2 };
      }),
      restoreSnapshot: vi.fn(async () => ({ errors: 0, restored: 2, skipped: 0 })),
      verifySnapshot: vi.fn(async () => ({ valid: true })),
      deleteSnapshot: vi.fn(async (id) => {
        await rm(join(snapshotsPath, id), { recursive: true, force: true });
      })
    };

    manager = new BackupManager({ storageManager, snapshotManager, filesPath });
    await manager.initialize();
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('creates a full backup containing storage snapshot metadata and uploaded files', async () => {
    const backup = await manager.createBackup({ name: 'Internal V1 test' });
    const snapshotFiles = join(snapshotsPath, backup.snapshotId, 'files');
    const savedFile = await readFile(join(snapshotFiles, 'report.txt'), 'utf-8');

    expect(backup.status).toBe('completed');
    expect(backup.filesIncluded).toBe(true);
    expect(backup.size).toBeGreaterThan(0);
    expect(savedFile).toBe('important file content');
    expect(records.get(`backup:${backup.id}`).status).toBe('completed');
    expect(snapshotManager.createSnapshot).toHaveBeenCalledWith('', {
      name: 'Internal V1 test',
      description: '',
      excludePrefixes: ['backup:']
    });
  });

  it('restores both file content and storage data without leaving post-backup files behind', async () => {
    const backup = await manager.createBackup({ name: 'Restore test' });
    await rm(join(filesPath, 'report.txt'));
    await writeFile(join(filesPath, 'post-backup.txt'), 'should be removed', 'utf-8');

    const result = await manager.restoreBackup(backup.id);
    const restoredFile = await readFile(join(filesPath, 'report.txt'), 'utf-8');
    const currentFiles = await readdir(filesPath);

    expect(result.success).toBe(true);
    expect(result.filesRestored).toBe(true);
    expect(result.restoreDurationMs).toBeGreaterThanOrEqual(0);
    expect(restoredFile).toBe('important file content');
    expect(currentFiles).toEqual(['report.txt']);
    expect(snapshotManager.restoreSnapshot).toHaveBeenCalledWith(backup.snapshotId, {
      overwrite: true,
      replaceNamespace: true,
      excludePrefixes: ['backup:']
    });
    expect(records.get(`backup:${backup.id}`).restoreDurationMs).toBeGreaterThanOrEqual(0);
  });

  it('rejects incremental backups until that backup mode is implemented', async () => {
    await expect(manager.createBackup({ type: 'incremental' }))
      .rejects.toThrow('Only full backups are supported in Internal V1');
  });

  it('verifies the storage snapshot and uploaded-file checksum', async () => {
    const backup = await manager.createBackup({ name: 'Verify test' });
    const valid = await manager.verifyBackup(backup.id);
    expect(valid.success).toBe(true);
    expect(valid.storage.valid).toBe(true);
    expect(valid.files.valid).toBe(true);

    await writeFile(join(snapshotsPath, backup.snapshotId, 'files', 'report.txt'), 'tampered');
    const invalid = await manager.verifyBackup(backup.id);
    expect(invalid.success).toBe(false);
    expect(invalid.files.valid).toBe(false);
  });

  it('does not claim an RTO until a restore has actually been measured', async () => {
    const rto = await manager.getRTO();
    expect(rto.measured).toBe(false);
    expect(rto.rto).toBeNull();
  });
});
