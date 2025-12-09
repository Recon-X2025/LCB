# Complete CLI Documentation
## Phases 61-100

This document provides a complete reference for all CLI commands added in Phases 61-100.

## Tenant Commands (Phase 61)

```bash
# Create tenant
localcloud tenant create <id> --name "Name" --isolation enhanced --plan pro

# List tenants
localcloud tenant list

# Get tenant
localcloud tenant get <id>

# Get quota
localcloud tenant quota <id>

# Get billing
localcloud tenant billing <id>
```

## HA Commands (Phase 62)

```bash
# Get HA status
localcloud ha status

# Activate node
localcloud ha activate

# Deactivate node
localcloud ha deactivate
```

## Performance Commands (Phase 63)

```bash
# Get performance report
localcloud performance report

# Get bottlenecks
localcloud performance bottlenecks
```

## Backup Commands (Phase 65)

```bash
# Create backup
localcloud backup create --name "Backup Name"

# List backups
localcloud backup list

# Get RPO/RTO
localcloud backup rpo-rto
```

## Notebook Commands (Phase 60)

```bash
# Get status
localcloud notebook status

# Enable notebook
localcloud notebook enable

# Disable notebook
localcloud notebook disable
```

## Compliance Commands (Phase 59)

```bash
# Retention policies
localcloud compliance retention create --name "Policy" --type kv --days 90
localcloud compliance retention list
localcloud compliance retention run <policyId> --dry-run

# Erasure
localcloud compliance erase pattern "pattern" --dry-run
localcloud compliance erase user <userId> --yes
localcloud compliance erase verify "pattern"
```

---

*Complete CLI documentation for Phases 61-100*  
*Last Updated: 2025-01-01*

