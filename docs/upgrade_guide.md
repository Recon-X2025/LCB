# Upgrade Guide

**Version:** 1.0  
**Last Updated:** $(date +%Y-%m-%d)

---

## Overview

This guide provides procedures for upgrading Cloud in a Box to a new version while maintaining zero downtime.

---

## Pre-Upgrade Checklist

- [ ] Review release notes for target version
- [ ] Verify current version: `localcloud version`
- [ ] Backup current installation
- [ ] Review breaking changes (if any)
- [ ] Test upgrade in staging environment
- [ ] Schedule maintenance window (if required)
- [ ] Notify stakeholders

---

## Upgrade Procedures

### Method 1: Rolling Upgrade (Recommended)

For multi-node clusters, use rolling upgrade:

#### Step 1: Prepare New Version

```bash
# Pull new version image
docker pull ghcr.io/karthik-iyer/cloud-in-a-box:v<new-version>

# Verify image signature
cosign verify --key cosign.pub ghcr.io/karthik-iyer/cloud-in-a-box:v<new-version>
```

#### Step 2: Update Deployment

```bash
# Update image tag in deployment
kubectl set image deployment/cloud-in-a-box \
  cloud-in-a-box=ghcr.io/karthik-iyer/cloud-in-a-box:v<new-version>

# Monitor rollout
kubectl rollout status deployment/cloud-in-a-box
```

#### Step 3: Verify Upgrade

```bash
# Check version
kubectl exec -it <pod> -- curl http://localhost:3001/api/version

# Health checks
kubectl exec -it <pod> -- curl http://localhost:3001/health

# Data integrity
python3 tests/chaos/verify_data_integrity.py
```

### Method 2: Blue-Green Deployment

For zero-downtime upgrades:

#### Step 1: Deploy New Version

```bash
# Deploy new version alongside current
kubectl apply -f deployment-v<new-version>.yaml
```

#### Step 2: Verify New Deployment

```bash
# Test new version
kubectl port-forward svc/cloud-in-a-box-v2 3002:3001

# Run smoke tests
curl http://localhost:3002/health
```

#### Step 3: Switch Traffic

```bash
# Update service selector
kubectl patch service cloud-in-a-box-service \
  -p '{"spec":{"selector":{"version":"v<new-version>"}}}'
```

#### Step 4: Scale Down Old Version

```bash
# Wait for traffic to drain
sleep 60

# Scale down old version
kubectl scale deployment cloud-in-a-box-v1 --replicas=0
```

---

## Zero-Downtime Upgrade Test

Run automated upgrade test:

```bash
bash scripts/upgrade_test.sh
```

This script:
- Deploys version A
- Runs baseline performance tests
- Upgrades to version B
- Monitors P95 latency
- Validates functionality
- Generates upgrade report

---

## Rollback Procedures

If upgrade fails:

### Quick Rollback

```bash
# Rollback deployment
kubectl rollout undo deployment/cloud-in-a-box

# Verify rollback
kubectl rollout status deployment/cloud-in-a-box
```

### Full Rollback

```bash
# Restore from backup
localcloud backup restore <backup-name>

# Redeploy previous version
kubectl set image deployment/cloud-in-a-box \
  cloud-in-a-box=ghcr.io/karthik-iyer/cloud-in-a-box:v<old-version>
```

---

## Post-Upgrade Verification

- [ ] Version confirmed: `localcloud version`
- [ ] Health checks passing
- [ ] All services operational
- [ ] Performance metrics within acceptable range
- [ ] Data integrity verified
- [ ] No error logs
- [ ] Monitoring and alerts functional

---

## Upgrade Types

### Patch Upgrade (v1.0.0 → v1.0.1)
- **Downtime:** None
- **Risk:** Low
- **Testing:** Smoke tests recommended

### Minor Upgrade (v1.0.0 → v1.1.0)
- **Downtime:** None (with rolling upgrade)
- **Risk:** Medium
- **Testing:** Full test suite recommended

### Major Upgrade (v1.0.0 → v2.0.0)
- **Downtime:** Planned maintenance window
- **Risk:** High
- **Testing:** Extended testing in staging required

---

## Troubleshooting

### Upgrade Fails

1. Check logs: `kubectl logs <pod>`
2. Verify image availability
3. Check resource constraints
4. Review breaking changes
5. Rollback if needed

### Performance Degradation

1. Compare metrics before/after
2. Review release notes for changes
3. Check resource allocation
4. Consider rollback if severe

### Data Migration Issues

1. Verify data migration scripts (if any)
2. Check data integrity
3. Review migration logs
4. Restore from backup if needed

---

## Best Practices

1. Always test upgrades in staging first
2. Create backups before upgrades
3. Use rolling upgrades for production
4. Monitor closely during upgrade
5. Have rollback plan ready
6. Document upgrade procedures
7. Schedule upgrades during low-traffic periods
8. Communicate upgrades to stakeholders

---

## Version Compatibility

| Current Version | Upgrade To | Compatible | Notes |
|----------------|------------|------------|-------|
| v1.0.x | v1.0.y | Yes | Patch upgrade |
| v1.0.x | v1.y.0 | Yes | Minor upgrade, review features |
| v1.x.x | v2.0.0 | No | Major upgrade, migration required |

---

## Support

For upgrade support:
- Documentation: `docs/UPGRADE_GUIDE.md`
- Support: [support email]
- Issues: [GitHub issues URL]

