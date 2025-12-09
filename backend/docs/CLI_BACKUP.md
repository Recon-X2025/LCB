# Backup CLI Documentation

## Overview

The `localcloud backup` command provides operations for creating, listing, restoring, and deleting encrypted backup bundles (.lcbundle files).

## Commands

### Create Backup

Create an encrypted backup bundle containing database, KV files, config, and keys.

**Syntax:**
```bash
localcloud backup create <name> [options]
```

**Arguments:**
- `<name>` - Backup name (will create `<name>.lcbundle`)

**Options:**
- `--no-config` - Exclude config.json
- `--no-keys` - Exclude keystore.json
- `--no-db` - Exclude database files
- `--no-kv` - Exclude KV storage files
- `--no-functions` - Exclude functions directory
- `--no-plugins` - Exclude plugins directory

**Examples:**
```bash
# Create full backup
localcloud backup create my-backup

# Create backup excluding functions and plugins
localcloud backup create db-backup --no-functions --no-plugins

# Create minimal backup (only DB and KV)
localcloud backup create minimal --no-config --no-keys --no-functions --no-plugins
```

**Output:**
```
Creating backup: my-backup...
✓ Backup created successfully!
  Name: my-backup
  ID: backup-1704067200000-a1b2c3d4
  File: ./data/backups/my-backup.lcbundle
  Size: 12.34 MB
  Checksum: a1b2c3d4e5f6...
  Created: 2024-01-01T00:00:00.000Z
  Includes: config, keys, db, kv, functions, plugins
```

### List Backups

List all available backup bundles.

**Syntax:**
```bash
localcloud backup list
```

**Output:**
```
Found 3 backup(s):

1. my-backup
   ID: backup-1704067200000-a1b2c3d4
   File: ./data/backups/my-backup.lcbundle
   Size: 12.34 MB
   Created: 2024-01-01T00:00:00.000Z
   Includes: config, keys, db, kv, functions, plugins

2. db-backup
   ID: backup-1704153600000-e5f6g7h8
   File: ./data/backups/db-backup.lcbundle
   Size: 8.90 MB
   Created: 2024-01-02T00:00:00.000Z
   Includes: db, kv
```

### Restore Backup

Restore from a backup bundle.

**Syntax:**
```bash
localcloud backup restore <file> [options]
```

**Arguments:**
- `<file>` - Backup bundle file path or name (will look in ./data/backups/)

**Options:**
- `-o, --overwrite` - Overwrite existing files
- `--no-config` - Skip config restoration
- `--no-keys` - Skip keys restoration
- `--no-db` - Skip database restoration
- `--no-kv` - Skip KV storage restoration
- `--no-functions` - Skip functions restoration
- `--no-plugins` - Skip plugins restoration

**Examples:**
```bash
# Restore full backup
localcloud backup restore my-backup.lcbundle --overwrite

# Restore only database
localcloud backup restore my-backup --no-config --no-keys --no-functions --no-plugins

# Restore from full path
localcloud backup restore /path/to/backup.lcbundle --overwrite
```

**Output:**
```
Restoring backup from: ./data/backups/my-backup.lcbundle...
⚠️  This will overwrite existing data if --overwrite is set.
✓ Backup restored successfully!
  Restored components:
    ✓ config
    ✓ keys
    ✓ db
    ✓ kv
    ✓ functions
    ✓ plugins
```

### Delete Backup

Delete a backup bundle.

**Syntax:**
```bash
localcloud backup delete <name>
```

**Arguments:**
- `<name>` - Backup name (without .lcbundle extension)

**Examples:**
```bash
# Delete backup
localcloud backup delete my-backup
```

**Output:**
```
Deleting backup: my-backup...
✓ Backup deleted successfully!
```

## Backup Bundle Format

Backup bundles (.lcbundle) are:
- **Encrypted** using AES-256-GCM
- **Compressed** using Gzip
- **Contains:**
  - `config.json` - System configuration
  - `keystore.json` - Encryption keys
  - `storage.db` - SQLite database
  - `kv-storage/` - KV storage files
  - `functions/` - Function definitions
  - `plugins/` - Plugin files
  - `metadata.json` - Backup metadata

## Use Cases

### Daily Backups

```bash
# Create daily backup
localcloud backup create daily-$(date +%Y%m%d)

# List recent backups
localcloud backup list
```

### Disaster Recovery

```bash
# Create backup before major changes
localcloud backup create pre-deployment-$(date +%Y%m%d)

# If something goes wrong, restore
localcloud backup restore pre-deployment-20240101 --overwrite
```

### Selective Restoration

```bash
# Restore only database, keeping current config
localcloud backup restore my-backup --no-config --no-keys --overwrite
```

### Cross-Node Migration

```bash
# On source node: create backup
localcloud backup create migration-backup

# Copy .lcbundle file to target node
# On target node: restore
localcloud backup restore migration-backup --overwrite
```

## Security Notes

- Backup bundles are encrypted using the same key storage system
- Encryption keys are stored in OS keychain (if available)
- Backup files should be stored securely
- Use `--no-keys` option if you want to manage keys separately

## Storage

Backups are stored in `./data/backups/`:
- `<name>.lcbundle` - Encrypted backup bundle
- `<name>.metadata.json` - Backup metadata

## Notes

- Backup names must be unique
- Restoring with `--overwrite` will replace existing files
- Without `--overwrite`, existing files are skipped
- Backup bundles are self-contained and portable

