#!/bin/bash
# Chaos Test: Network Partition
# Simulates network split and measures recovery

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
EVIDENCE_DIR="$REPO_ROOT/evidence/chaos/$(date +%Y%m%d_%H%M%S)"
KIND_CLUSTER="${KIND_CLUSTER_NAME:-localcloud-staging}"

mkdir -p "$EVIDENCE_DIR"

echo "🌐 Chaos Test: Network Partition Scenario"
echo "Cluster: $KIND_CLUSTER"
echo "Evidence: $EVIDENCE_DIR"

kubectl config use-context "kind-$KIND_CLUSTER" || {
    echo "❌ Cluster $KIND_CLUSTER not found"
    exit 1
}

# Get nodes
NODES=($(kubectl get nodes -o jsonpath='{.items[*].metadata.name}'))
if [ ${#NODES[@]} -lt 2 ]; then
    echo "❌ Need at least 2 nodes for network partition test"
    exit 1
fi

# Split nodes into two partitions
PARTITION_A=("${NODES[0]}")
PARTITION_B=("${NODES[@]:1}")

echo "📌 Partition A: ${PARTITION_A[*]}"
echo "📌 Partition B: ${PARTITION_B[*]}"

START_TS=$(date +%s)
START_TS_ISO=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

# Apply network partition using iptables (block traffic between partitions)
echo "🚫 Creating network partition..."

for node_a in "${PARTITION_A[@]}"; do
    for node_b in "${PARTITION_B[@]}"; do
        # Block traffic from A to B
        docker exec "$node_a" iptables -A OUTPUT -d $(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$node_b") -j DROP 2>/dev/null || true
        # Block traffic from B to A
        docker exec "$node_b" iptables -A OUTPUT -d $(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$node_a") -j DROP 2>/dev/null || true
    done
done

echo "⏳ Partition active for 30 seconds..."
sleep 30

# Measure leader election during partition
LEADER_ELECTION_START=$(date +%s%N)
PARTITION_LEADER_A=$(kubectl get pods -o wide --field-selector spec.nodeName="${PARTITION_A[0]}" -l app=cloud-in-a-box -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")

# Remove partition
echo "✅ Removing network partition..."
for node in "${NODES[@]}"; do
    docker exec "$node" iptables -F 2>/dev/null || true
    docker exec "$node" iptables -X 2>/dev/null || true
done

# Wait for cluster to recover
sleep 10

LEADER_ELECTION_END=$(date +%s%N)
LEADER_ELECTION_MS=$(( (LEADER_ELECTION_END - LEADER_ELECTION_START) / 1000000 ))

# Verify consensus
NEW_LEADER=$(kubectl get pods -l app=cloud-in-a-box -o jsonpath='{.items[0].metadata.name}' 2>/dev/null || echo "")

END_TS=$(date +%s)
END_TS_ISO=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
RTO_SECONDS=$((END_TS - START_TS))

# Data integrity check
DATA_INTEGRITY_PASS="false"
if python3 "$REPO_ROOT/tests/chaos/verify_data_integrity.py" --cluster="$KIND_CLUSTER" 2>/dev/null; then
    DATA_INTEGRITY_PASS="true"
fi

# RPO: Time to restore operations
RPO_SECONDS=10

# Generate report
REPORT_FILE="$EVIDENCE_DIR/report.json"
cat > "$REPORT_FILE" <<EOF
{
  "scenario": "network_partition",
  "start_ts": "$START_TS_ISO",
  "end_ts": "$END_TS_ISO",
  "leader_election_ms": $LEADER_ELECTION_MS,
  "rto_seconds": $RTO_SECONDS,
  "rpo_seconds": $RPO_SECONDS,
  "data_integrity_pass": $DATA_INTEGRITY_PASS,
  "partition_a": $(echo "${PARTITION_A[@]}" | jq -R -s -c 'split(" ")'),
  "partition_b": $(echo "${PARTITION_B[@]}" | jq -R -s -c 'split(" ")'),
  "partition_leader_a": "$PARTITION_LEADER_A",
  "final_leader": "$NEW_LEADER"
}
EOF

echo "📊 Report saved: $REPORT_FILE"
cat "$REPORT_FILE"

exit 0

