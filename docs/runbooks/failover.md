# Failover Runbook

**Version:** 1.0  
**Last Updated:** $(date +%Y-%m-%d)

---

## Overview

This runbook provides procedures for executing failover operations when the primary node or service becomes unavailable.

---

## Prerequisites

- Access to cluster management (kubectl)
- Backup verification completed
- Secondary nodes healthy and ready

---

## Failover Procedures

### Automatic Failover

Cloud in a Box includes automatic failover capabilities:

1. **Health Monitoring**
   - Continuous health checks every 5 seconds
   - Failure detection threshold: 3 consecutive failures

2. **Leader Election**
   - Automatic leader election via Raft consensus
   - Failover time: < 30 seconds

3. **Data Replication**
   - Synchronous replication to secondary nodes
   - Zero data loss during failover

### Manual Failover

If automatic failover fails or manual intervention is required:

#### Step 1: Verify Current State

```bash
# Check cluster status
kubectl get nodes
kubectl get pods -l app=cloud-in-a-box

# Check current leader
kubectl exec -it <leader-pod> -- curl http://localhost:3001/api/cluster/leader
```

#### Step 2: Identify Primary Failure

```bash
# Check primary node health
kubectl describe node <primary-node>

# Check pod logs
kubectl logs <primary-pod> --tail=100
```

#### Step 3: Promote Secondary Node

```bash
# Drain primary node
kubectl drain <primary-node> --ignore-daemonsets --delete-emptydir-data

# Wait for leader election
kubectl wait --for=condition=ready pod -l app=cloud-in-a-box --timeout=60s
```

#### Step 4: Verify Failover

```bash
# Check new leader
kubectl exec -it <new-leader-pod> -- curl http://localhost:3001/health

# Verify data integrity
python3 tests/chaos/verify_data_integrity.py --cluster=localcloud-staging

# Check replication lag
kubectl exec -it <new-leader-pod> -- curl http://localhost:3001/api/cluster/replication/lag
```

#### Step 5: Update DNS/Routing

If using external load balancer:
- Update DNS to point to new leader
- Update load balancer backend pools
- Verify traffic routing

---

## Post-Failover Checklist

- [ ] New leader is healthy and responsive
- [ ] All services operational
- [ ] Data integrity verified
- [ ] Replication lag acceptable (< 5 seconds)
- [ ] Monitoring and alerts configured
- [ ] Incident log updated
- [ ] Stakeholders notified

---

## Rollback Procedures

If failover to secondary fails:

1. **Restore Primary**
   ```bash
   # Restart primary node
   kubectl uncordon <primary-node>
   kubectl delete pod <primary-pod>  # Force restart
   ```

2. **Force Leader Election**
   ```bash
   kubectl exec -it <primary-pod> -- curl -X POST http://localhost:3001/api/cluster/force-election
   ```

3. **Verify Restoration**
   - Health checks passing
   - Services operational
   - Data consistency verified

---

## Recovery Time Objectives (RTO)

- **Target RTO:** < 5 minutes
- **Maximum RTO:** < 15 minutes
- **Recovery Point Objective (RPO):** < 1 second (synchronous replication)

---

## Testing

Run automated failover drills:

```bash
bash scripts/failover_drill.sh
```

---

## Escalation

If failover cannot be completed within 15 minutes:
1. Escalate to on-call engineer
2. Contact cluster administrator
3. Initiate incident response procedures

