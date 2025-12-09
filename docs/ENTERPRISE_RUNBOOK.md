# Enterprise Runbook
## Local Cloud in a Box - Operations Guide

**Version:** 1.0  
**Last Updated:** 2024

---

## Table of Contents

1. [Installation](#installation)
2. [Backup Procedures](#backup-procedures)
3. [Snapshot Restore](#snapshot-restore)
4. [Monitoring](#monitoring)
5. [Recovery Procedures](#recovery-procedures)
6. [Troubleshooting](#troubleshooting)

---

## Installation

### System Requirements

- **Operating System:** macOS 10.15+, Windows 10+, or Linux (Ubuntu 20.04+)
- **RAM:** Minimum 4GB, Recommended 8GB+
- **Disk Space:** Minimum 10GB free space
- **Network:** Internet connection for online activation (optional)

### Installation Steps

#### macOS

1. Download the `.dmg` installer
2. Double-click to mount the disk image
3. Drag "Local Cloud in a Box" to Applications folder
4. Launch from Applications
5. Follow the onboarding wizard

#### Windows

1. Download the `.exe` installer
2. Run the installer as Administrator
3. Follow the installation wizard
4. Launch from Start Menu
5. Follow the onboarding wizard

#### Linux

**AppImage:**
1. Download the `.AppImage` file
2. Make executable: `chmod +x LocalCloud-*.AppImage`
3. Run: `./LocalCloud-*.AppImage`
4. Follow the onboarding wizard

**Debian/Ubuntu:**
1. Download the `.deb` package
2. Install: `sudo dpkg -i localcloud-*.deb`
3. Launch: `localcloud start`
4. Follow the onboarding wizard

### Post-Installation

1. Complete the onboarding wizard:
   - Create admin account
   - Configure tenant
   - Select storage engine
   - Set policy profile

2. Activate license (if required):
   - Offline: Upload license file
   - Online: Enter license key

3. Verify installation:
   ```bash
   localcloud status
   ```

---

## Backup Procedures

### Automated Backups

Backups can be scheduled via the CLI or API:

```bash
# Create backup
localcloud backup create my-backup

# List backups
localcloud backup list

# Schedule automatic backups (cron example)
0 2 * * * localcloud backup create auto-$(date +\%Y\%m\%d)
```

### Manual Backup

1. **Via CLI:**
   ```bash
   localcloud backup create manual-backup-$(date +%Y%m%d)
   ```

2. **Via API:**
   ```bash
   curl -X POST http://localhost:3001/api/backup/create \
     -H "Content-Type: application/json" \
     -d '{"name": "manual-backup"}'
   ```

### Backup Contents

Backups include:
- Database files
- KV storage
- Configuration files
- Encryption keys (encrypted)
- Functions
- Plugins

### Backup Storage

- Default location: `./data/backups/`
- Backup format: `.lcbundle` (encrypted, compressed)
- Retention: Manual (configure retention policy)

### Backup Verification

```bash
# Verify backup integrity
localcloud backup verify backup-name
```

---

## Snapshot Restore

### Creating Snapshots

1. **Via UI:**
   - Navigate to Sync → Snapshots
   - Click "Create Snapshot"
   - Select components to include
   - Click "Create"

2. **Via CLI:**
   ```bash
   localcloud snapshot create my-snapshot
   ```

3. **Via API:**
   ```bash
   curl -X POST http://localhost:3001/api/sync/snapshots/create \
     -H "Content-Type: application/json" \
     -d '{"name": "my-snapshot", "includeKV": true}'
   ```

### Restoring Snapshots

**⚠️ WARNING: Restore will overwrite existing data**

1. **Via UI:**
   - Navigate to Sync → Snapshots
   - Select snapshot
   - Click "Restore"
   - Confirm restoration

2. **Via CLI:**
   ```bash
   localcloud snapshot restore my-snapshot
   ```

3. **Via API:**
   ```bash
   curl -X POST http://localhost:3001/api/sync/snapshots/restore \
     -H "Content-Type: application/json" \
     -d '{"snapshotId": "snapshot-id"}'
   ```

### Snapshot Best Practices

- Create snapshots before major changes
- Test restore procedures regularly
- Store snapshots in secure, off-site location
- Document snapshot contents

---

## Monitoring

### System Metrics

Access via UI: Dashboard → Monitoring

Key metrics to monitor:
- **CPU Usage:** Should be < 80%
- **Memory Usage:** Should be < 85%
- **Disk Usage:** Should be < 90%
- **Queue Depth:** Monitor for backlogs
- **Function Execution Time:** Watch for slow functions

### Service Health

```bash
# Check service status
localcloud status

# View service logs
localcloud logs

# Monitor in real-time
localcloud logs --follow
```

### Alert Configuration

1. Navigate to Alerts → Create Alert
2. Configure conditions:
   - Metric (CPU, Memory, Queue, etc.)
   - Threshold
   - Window
   - Severity
3. Set actions:
   - Log
   - Audit
   - Notification

### Performance Monitoring

```bash
# Run benchmarks
cd benchmarks
npm run benchmark:all

# Generate performance report
node profiler.js
```

---

## Recovery Procedures

### Service Recovery

**If service is down:**

1. Check status:
   ```bash
   localcloud status
   ```

2. Check logs:
   ```bash
   localcloud logs --tail 100
   ```

3. Restart service:
   ```bash
   localcloud restart
   ```

### Data Recovery

**From Backup:**

1. List available backups:
   ```bash
   localcloud backup list
   ```

2. Restore backup:
   ```bash
   localcloud backup restore backup-name
   ```

**From Snapshot:**

1. List snapshots:
   ```bash
   localcloud snapshot list
   ```

2. Restore snapshot:
   ```bash
   localcloud snapshot restore snapshot-name
   ```

### Disaster Recovery

**Complete System Recovery:**

1. Install Local Cloud in a Box on new system
2. Restore from backup:
   ```bash
   localcloud backup restore latest-backup
   ```
3. Verify data integrity
4. Update configuration if needed
5. Restart services

### Database Recovery

**If database is corrupted:**

1. Stop service:
   ```bash
   localcloud stop
   ```

2. Restore from backup:
   ```bash
   localcloud backup restore backup-name --component db
   ```

3. Start service:
   ```bash
   localcloud start
   ```

---

## Troubleshooting

### Common Issues

#### Service Won't Start

1. Check port availability:
   ```bash
   lsof -i :3001
   ```

2. Check logs:
   ```bash
   localcloud logs
   ```

3. Verify configuration:
   ```bash
   cat config.json
   ```

#### High Memory Usage

1. Check memory metrics:
   ```bash
   localcloud status
   ```

2. Review function execution:
   - Check for memory leaks
   - Review function timeouts

3. Increase memory limits (if needed)

#### Storage Issues

1. Check disk space:
   ```bash
   df -h
   ```

2. Check storage engine:
   ```bash
   localcloud storage stats
   ```

3. Clean up old data:
   ```bash
   localcloud storage cleanup
   ```

### Support Bundle

Generate support bundle for troubleshooting:

```bash
localcloud support bundle support-bundle.zip
```

Bundle includes:
- System information
- Logs
- Traces
- Configuration (redacted)
- Storage metadata

### Getting Help

1. Check documentation: `docs/`
2. Review logs: `localcloud logs`
3. Generate support bundle: `localcloud support bundle`
4. Contact support with bundle

---

## Appendix

### Configuration Files

- **Main Config:** `config.json`
- **Storage Config:** `data/storage-config.json`
- **License:** `data/license.json`

### Important Directories

- **Data:** `./data/`
- **Logs:** `./logs/`
- **Backups:** `./data/backups/`
- **Snapshots:** `./data/snapshots/`

### Default Ports

- **API:** 3001
- **Web UI:** 3000 (if separate)

### Security Considerations

- Change default passwords
- Enable encryption
- Configure firewall rules
- Regular security updates
- Audit log review

---

**End of Runbook**

