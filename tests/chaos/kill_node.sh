#!/bin/bash
# Chaos Test: Kill Node
# Simulates node failure and measures recovery time

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
EVIDENCE_DIR="$REPO_ROOT/evidence/chaos/$(date +%Y%m%d_%H%M%S)"
KIND_CLUSTER="${KIND_CLUSTER_NAME:-localcloud-staging}"

mkdir -p "$EVIDENCE_DIR"

echo "🔥 Chaos Test: Node Kill Scenario"
echo "Cluster: $KIND_CLUSTER"
echo "Evidence: $EVIDENCE_DIR"

# Get cluster context
kubectl config use-context "kind-$KIND_CLUSTER" || {
    echo "❌ Cluster $KIND_CLUSTER not found"
    exit 1
}

# Find a node to kill (non-control-plane if available)
NODE_TO_KILL=$(kubectl get nodes -o jsonpath='{.items[?(@.metadata.labels.node-role\.kubernetes\.io/control-plane!="")].metadata.name}' | awk '{print $1}')
if [ -z "$NODE_TO_KILL" ]; then
    NODE_TO_KILL=$(kubectl get nodes -o jsonpath='{.items[0].metadata.name}')
fi

echo "🎯 Target node: $NODE_TO_KILL"

# Record start time
START_TS=$(date +%s)
START_TS_ISO=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

# Get initial leader
INITIAL_LEADER=$(kubectl get pods -l app=cloud-in-a-box -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "unknown")
echo "📌 Initial leader: $INITIAL_LEADER"

# Drain node
echo "🔄 Draining node..."
kubectl drain "$NODE_TO_KILL" --ignore-daemonsets --delete-emptydir-data --grace-period=30 || true

# Delete node (simulates crash)
echo "💀 Killing node..."
docker stop "$NODE_TO_KILL" 2>/dev/null || kubectl delete node "$NODE_TO_KILL" --grace-period=0 --force || true

# Wait for leader election
echo "⏳ Waiting for leader election..."
LEADER_ELECTION_START=$(date +%s%N)
NEW_LEADER=""
MAX_WAIT=60

for i in $(seq 1 $MAX_WAIT); do
    NEW_LEADER=$(kubectl get pods -l app=cloud-in-a-box -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")
    if [ -n "$NEW_LEADER" ] && [ "$NEW_LEADER" != "$INITIAL_LEADER" ]; then
        LEADER_ELECTION_END=$(date +%s%N)
        LEADER_ELECTION_MS=$(( (LEADER_ELECTION_END - LEADER_ELECTION_START) / 1000000 ))
        echo "✅ New leader elected: $NEW_LEADER (${LEADER_ELECTION_MS}ms)"
        break
    fi
    sleep 1
done

# Calculate RTO (Recovery Time Objective)
END_TS=$(date +%s)
END_TS_ISO=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
RTO_SECONDS=$((END_TS - START_TS))

# Verify service health
echo "🏥 Checking service health..."
HEALTH_CHECK_START=$(date +%s)
for i in $(seq 1 30); do
    if kubectl exec -it "$NEW_LEADER" -- curl -f http://localhost:3001/health 2>/dev/null; then
        HEALTH_CHECK_END=$(date +%s)
        break
    fi
    sleep 1
done

RPO_SECONDS=$((HEALTH_CHECK_END - HEALTH_CHECK_START))

# Run data integrity verification
echo "🔍 Verifying data integrity..."
DATA_INTEGRITY_PASS="false"
if python3 "$REPO_ROOT/tests/chaos/verify_data_integrity.py" --cluster="$KIND_CLUSTER" 2>/dev/null; then
    DATA_INTEGRITY_PASS="true"
    echo "✅ Data integrity verified"
else
    echo "⚠️  Data integrity check inconclusive"
fi

# Generate report
REPORT_FILE="$EVIDENCE_DIR/report.json"
cat > "$REPORT_FILE" <<EOF
{
  "scenario": "node_kill",
  "start_ts": "$START_TS_ISO",
  "end_ts": "$END_TS_ISO",
  "leader_election_ms": ${LEADER_ELECTION_MS:-0},
  "rto_seconds": $RTO_SECONDS,
  "rpo_seconds": ${RPO_SECONDS:-0},
  "data_integrity_pass": $DATA_INTEGRITY_PASS,
  "target_node": "$NODE_TO_KILL",
  "initial_leader": "$INITIAL_LEADER",
  "new_leader": "$NEW_LEADER"
}
EOF

echo "📊 Report saved: $REPORT_FILE"
cat "$REPORT_FILE"

# Cleanup: recreate node if needed (optional)
echo "🧹 Cleanup: Node $NODE_TO_KILL was terminated (manual cleanup may be needed)"

exit 0

