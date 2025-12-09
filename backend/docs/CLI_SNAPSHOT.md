# Storage Snapshot CLI Documentation

## Overview

The `localcloud snapshot` command provides operations for creating, listing, restoring, and deleting storage snapshots. Snapshots capture the state of a namespace at a specific point in time and can be restored later.

## Commands

### Create Snapshot

Create a snapshot of a namespace.

**Syntax:**
```bash
localcloud snapshot create <namespace> [options]
```

**Arguments:**
- `<namespace>` - Namespace to snapshot (e.g., `kv`, `functions`, `users`)

**Options:**
- `-n, --name <name>` - Custom snapshot name (default: auto-generated)
- `-d, --description <description>` - Snapshot description

**Examples:**
```bash
# Create snapshot with auto-generated name
localcloud snapshot create kv

# Create snapshot with custom name
localcloud snapshot create kv --name "backup-2024-01-01"

# Create snapshot with description
localcloud snapshot create functions --name "pre-deployment" --description "Snapshot before deployment"
```

**Output:**
```
Creating snapshot for namespace: kv...
✓ Snapshot created successfully!
  ID: snapshot-1704067200000-a1b2c3d4
  Name: backup-2024-01-01
  Namespace: kv
  Keys: 150
  Size: 245.67 KB
  Created: 2024-01-01T00:00:00.000Z
```

### List Snapshots

List all snapshots, optionally filtered by namespace.

**Syntax:**
```bash
localcloud snapshot list [namespace]
```

**Arguments:**
- `[namespace]` - Optional namespace filter

**Examples:**
```bash
# List all snapshots
localcloud snapshot list

# List snapshots for specific namespace
localcloud snapshot list kv
```

**Output:**
```
Found 3 snapshot(s):

1. backup-2024-01-01
   ID: snapshot-1704067200000-a1b2c3d4
   Namespace: kv
   Keys: 150
   Size: 245.67 KB
   Created: 2024-01-01T00:00:00.000Z
   Description: Daily backup

2. pre-deployment
   ID: snapshot-1704153600000-e5f6g7h8
   Namespace: functions
   Keys: 25
   Size: 12.34 KB
   Created: 2024-01-02T00:00:00.000Z
```

### Restore Snapshot

Restore a snapshot to a namespace.

**Syntax:**
```bash
localcloud snapshot restore <snapshot-id> [options]
```

**Arguments:**
- `<snapshot-id>` - Snapshot ID to restore

**Options:**
- `-n, --namespace <namespace>` - Override target namespace (default: original namespace)
- `-o, --overwrite` - Overwrite existing keys (default: skip existing keys)

**Examples:**
```bash
# Restore snapshot to original namespace
localcloud snapshot restore snapshot-1704067200000-a1b2c3d4

# Restore to different namespace
localcloud snapshot restore snapshot-1704067200000-a1b2c3d4 --namespace kv-backup

# Restore with overwrite
localcloud snapshot restore snapshot-1704067200000-a1b2c3d4 --overwrite
```

**Output:**
```
Restoring snapshot: snapshot-1704067200000-a1b2c3d4...
✓ Snapshot restored successfully!
  Namespace: kv
  Restored: 150 keys
  Skipped: 0 keys
```

### Delete Snapshot

Delete a snapshot.

**Syntax:**
```bash
localcloud snapshot delete <snapshot-id>
```

**Arguments:**
- `<snapshot-id>` - Snapshot ID to delete

**Examples:**
```bash
# Delete snapshot
localcloud snapshot delete snapshot-1704067200000-a1b2c3d4
```

**Output:**
```
Deleting snapshot: snapshot-1704067200000-a1b2c3d4...
✓ Snapshot deleted successfully!
```

## Use Cases

### Backup Before Deployment

```bash
# Create snapshot before deployment
localcloud snapshot create functions --name "pre-deployment-$(date +%Y%m%d)"

# Deploy changes...

# If something goes wrong, restore
localcloud snapshot restore snapshot-<id> --overwrite
```

### Daily Backups

```bash
# Create daily backup
localcloud snapshot create kv --name "daily-$(date +%Y%m%d)" --description "Daily backup"

# List recent backups
localcloud snapshot list kv
```

### Namespace Migration

```bash
# Create snapshot of source namespace
localcloud snapshot create old-namespace --name "migration-backup"

# Restore to new namespace
localcloud snapshot restore snapshot-<id> --namespace new-namespace
```

## Snapshot Storage

Snapshots are stored in `./data/snapshots/storage/` directory. Each snapshot has:
- `snapshot.json` - Snapshot data (keys and values)
- `metadata.json` - Snapshot metadata (ID, name, namespace, etc.)
- `storage.db` - Database file (if using SQLite engine)

## Notes

- Snapshots include tier metadata for each key
- Snapshots are namespace-scoped
- Restoring a snapshot does not delete keys that weren't in the snapshot
- Use `--overwrite` flag to replace existing keys during restore
- Snapshot IDs are auto-generated and include timestamp

