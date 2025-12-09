# Backup & Restore Runbook

**Version:** 1.0  
**Last Updated:** $(date +%Y-%m-%d)

---

## Overview

This runbook provides procedures for creating backups and restoring data in Cloud in a Box.

---

## Backup Procedures

### Automated Backups

Backups run automatically on schedule:

```bash
# View backup schedule
kubectl get cronjob backup-scheduler

# Manual backup trigger
kubectl create job --from=cronjob/backup-scheduler backup-$(date +%s)
```

### Manual Backup

#### Step 1: Create Backup

```bash
# Via API
curl -X POST http://localhost:3001/api/backup/create \
  -H "Content-Type: application/json" \
  -d '{"name": "manual-backup-'$(date +%Y%m%d)'"}'

# Via CLI
localcloud backup create manual-backup-$(date +%Y%m%d)
```

#### Step 2: Verify Backup

```bash
# List backups
localcloud backup list

# Verify backup integrity
localcloud backup verify <backup-name>
```

#### Step 3: Store Backup

- Backups stored in: `data/backups/`
- Copy to secure location:
  ```bash
  cp -r data/backups/<backup-name> /secure/backup-location/
  ```

---

## Restore Procedures

### Full System Restore

#### Step 1: Prepare Environment

```bash
# Stop services
kubectl scale deployment cloud-in-a-box --replicas=0

# Backup current state (safety)
cp -r data/ data-backup-$(date +%s)/
```

#### Step 2: Restore Backup

```bash
# Via API
curl -X POST http://localhost:3001/api/backup/restore \
  -H "Content-Type: application/json" \
  -d '{"name": "<backup-name>"}'

# Via CLI
localcloud backup restore <backup-name>
```

#### Step 3: Verify Restore

```bash
# Run verification script
bash scripts/backup_restore_test.sh

# Check data integrity
python3 tests/chaos/verify_data_integrity.py
```

#### Step 4: Restart Services

```bash
# Scale back up
kubectl scale deployment cloud-in-a-box --replicas=3

# Verify health
kubectl wait --for=condition=ready pod -l app=cloud-in-a-box --timeout=120s
```

### Partial Restore

#### Restore Specific Namespace

```bash
localcloud backup restore <backup-name> --namespace=<namespace>
```

#### Restore Specific Dataset

```bash
localcloud backup restore <backup-name> --dataset=<dataset-name>
```

---

## Backup Retention Policy

- **Daily backups:** Retained for 30 days
- **Weekly backups:** Retained for 12 weeks
- **Monthly backups:** Retained for 12 months
- **Yearly backups:** Retained indefinitely

---

## Backup Locations

- **Primary:** `data/backups/`
- **Secondary:** Remote storage (configured)
- **Offsite:** External backup service (if configured)

---

## Verification

Run backup/restore verification:

```bash
bash scripts/backup_restore_test.sh
```

Expected output:
- Checksum match
- Data integrity verified
- Services operational

---

## Troubleshooting

### Backup Fails

1. Check disk space: `df -h`
2. Check permissions: `ls -la data/backups/`
3. Review logs: `kubectl logs <backup-pod>`

### Restore Fails

1. Verify backup integrity: `localcloud backup verify <backup-name>`
2. Check disk space
3. Verify backup format compatibility
4. Review restore logs

### Data Corruption After Restore

1. Restore from earlier backup
2. Compare checksums
3. Review audit logs for anomalies
4. Contact support if issue persists

---

## Emergency Procedures

### Critical Data Loss

1. **Immediate Actions:**
   - Stop write operations
   - Identify last known good backup
   - Notify stakeholders

2. **Recovery:**
   - Restore from most recent backup
   - Verify data integrity
   - Resume operations with monitoring

3. **Post-Incident:**
   - Root cause analysis
   - Review backup procedures
   - Update retention policies if needed

---

## Best Practices

1. Test backups regularly (monthly)
2. Store backups in multiple locations
3. Encrypt backups at rest
4. Document backup procedures
5. Train team on restore procedures
6. Maintain backup inventory
7. Regular backup verification

