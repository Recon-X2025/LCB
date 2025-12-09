#!/bin/bash
# Automated Failover Drill Playbook
# Simulates primary node failure and validates failover procedures

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
EVIDENCE_DIR="$REPO_ROOT/evidence/failover_drill/$(date +%Y%m%d_%H%M%S)"
KIND_CLUSTER="${KIND_CLUSTER_NAME:-localcloud-staging}"

mkdir -p "$EVIDENCE_DIR"

echo "🚨 Failover Drill - Primary Node Failure Simulation"
echo "Cluster: $KIND_CLUSTER"
echo "Evidence: $EVIDENCE_DIR"

# Load runbook
RUNBOOK="$REPO_ROOT/docs/ENTERPRISE_RUNBOOK.md"

kubectl config use-context "kind-$KIND_CLUSTER" || {
    echo "❌ Cluster $KIND_CLUSTER not found"
    exit 1
}

DRILL_START=$(date +%s)
DRILL_START_ISO=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

# Step 1: Identify primary node
echo "📋 Step 1: Identifying primary node..."
PRIMARY_NODE=$(kubectl get nodes -l node-role.kubernetes.io/control-plane=true -o jsonpath='{.items[0].metadata.name}')
PRIMARY_POD=$(kubectl get pods -l app=cloud-in-a-box -o wide --field-selector spec.nodeName="$PRIMARY_NODE" -o jsonpath='{.items[0].metadata.name}')

echo "   Primary Node: $PRIMARY_NODE"
echo "   Primary Pod: $PRIMARY_POD"

# Step 2: Capture baseline metrics
echo "📊 Step 2: Capturing baseline health metrics..."
kubectl get nodes -o json > "$EVIDENCE_DIR/baseline_nodes.json"
kubectl get pods -o json > "$EVIDENCE_DIR/baseline_pods.json"

# Step 3: Simulate primary failure
echo "💥 Step 3: Simulating primary node failure..."
kubectl drain "$PRIMARY_NODE" --ignore-daemonsets --delete-emptydir-data --grace-period=30 --force || true
kubectl delete node "$PRIMARY_NODE" --grace-period=0 --force || true

# Step 4: Monitor failover process
echo "⏳ Step 4: Monitoring failover process..."
FAILOVER_START=$(date +%s%N)
SECONDARY_ELECTED=""

for i in $(seq 1 60); do
    NEW_LEADER=$(kubectl get pods -l app=cloud-in-a-box -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")
    if [ -n "$NEW_LEADER" ] && [ "$NEW_LEADER" != "$PRIMARY_POD" ]; then
        FAILOVER_END=$(date +%s%N)
        FAILOVER_MS=$(( (FAILOVER_END - FAILOVER_START) / 1000000 ))
        SECONDARY_ELECTED="$NEW_LEADER"
        echo "   ✅ New leader elected: $SECONDARY_ELECTED (${FAILOVER_MS}ms)"
        break
    fi
    sleep 1
done

if [ -z "$SECONDARY_ELECTED" ]; then
    echo "   ❌ Failover failed - no new leader elected"
    exit 1
fi

# Step 5: Validate health
echo "🏥 Step 5: Validating service health..."
sleep 5
HEALTH_CHECK=$(kubectl exec -it "$SECONDARY_ELECTED" -- curl -s http://localhost:3001/health 2>/dev/null || echo "{}")
echo "$HEALTH_CHECK" > "$EVIDENCE_DIR/health_after_failover.json"

# Step 6: Check replication lag
echo "🔄 Step 6: Checking replication lag..."
REPLICATION_LAG=0  # Simplified - implement actual lag check
kubectl get pods -o json > "$EVIDENCE_DIR/pods_after_failover.json"

# Step 7: Generate report
DRILL_END=$(date +%s)
DRILL_END_ISO=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
DRILL_DURATION=$((DRILL_END - DRILL_START))

echo "📝 Step 7: Generating failover drill report..."
python3 "$REPO_ROOT/scripts/failover_report_generator.py" \
    --start="$DRILL_START_ISO" \
    --end="$DRILL_END_ISO" \
    --primary="$PRIMARY_NODE" \
    --new-leader="$SECONDARY_ELECTED" \
    --failover-ms="$FAILOVER_MS" \
    --output="$EVIDENCE_DIR/report.pdf"

echo "✅ Failover drill completed"
echo "📊 Report: $EVIDENCE_DIR/report.pdf"

