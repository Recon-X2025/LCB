#!/bin/bash
# Backup and Restore Verification Script

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
EVIDENCE_DIR="$REPO_ROOT/evidence/backup_restore/$(date +%Y%m%d_%H%M%S)"
KIND_CLUSTER="${KIND_CLUSTER_NAME:-localcloud-staging}"

mkdir -p "$EVIDENCE_DIR"

echo "💾 Running Backup & Restore Verification Test..."

kubectl config use-context "kind-$KIND_CLUSTER" || {
    echo "❌ Cluster not found"
    exit 1
}

# Step 1: Create test data
echo "📝 Step 1: Creating test data..."
TEST_KEY="backup-test-$(date +%s)"
TEST_VALUE='{"data": "backup-test-data", "checksum": "test123"}'

# Create data in original namespace
kubectl exec -it deployment/cloud-in-a-box -- \
    curl -s -X POST "http://localhost:3001/api/kv-store/$TEST_KEY" \
    -H "Content-Type: application/json" \
    -d "{\"value\": $TEST_VALUE}" > "$EVIDENCE_DIR/create_response.json"

# Step 2: Calculate checksum of original data
ORIGINAL_CHECKSUM=$(echo -n "$TEST_VALUE" | sha256sum | cut -d' ' -f1)
echo "   Original checksum: $ORIGINAL_CHECKSUM"

# Step 3: Create backup
echo "💾 Step 2: Creating backup..."
BACKUP_NAME="backup-$(date +%Y%m%d_%H%M%S)"
kubectl exec -it deployment/cloud-in-a-box -- \
    curl -s -X POST "http://localhost:3001/api/backup/create" \
    -H "Content-Type: application/json" \
    -d "{\"name\": \"$BACKUP_NAME\"}" > "$EVIDENCE_DIR/backup_response.json"

# Step 4: Restore to new namespace
echo "♻️  Step 3: Restoring to new namespace..."
RESTORE_NAMESPACE="restore-test-$(date +%s)"
kubectl create namespace "$RESTORE_NAMESPACE" || true

# Restore backup (implementation depends on your restore mechanism)
kubectl exec -it deployment/cloud-in-a-box -- \
    curl -s -X POST "http://localhost:3001/api/backup/restore" \
    -H "Content-Type: application/json" \
    -d "{\"name\": \"$BACKUP_NAME\", \"namespace\": \"$RESTORE_NAMESPACE\"}" > "$EVIDENCE_DIR/restore_response.json"

# Step 5: Verify restored data
echo "🔍 Step 4: Verifying restored data..."
sleep 5

RESTORED_VALUE=$(kubectl exec -it deployment/cloud-in-a-box -n "$RESTORE_NAMESPACE" -- \
    curl -s "http://localhost:3001/api/kv-store/$TEST_KEY" 2>/dev/null | \
    jq -r '.value' || echo "{}")

RESTORED_CHECKSUM=$(echo -n "$RESTORED_VALUE" | sha256sum | cut -d' ' -f1)
echo "   Restored checksum: $RESTORED_CHECKSUM"

# Step 6: Compare checksums
CHECKSUM_MATCH="false"
if [ "$ORIGINAL_CHECKSUM" = "$RESTORED_CHECKSUM" ]; then
    CHECKSUM_MATCH="true"
    echo "✅ Checksums match!"
else
    echo "❌ Checksum mismatch!"
fi

# Generate report
cat > "$EVIDENCE_DIR/report.json" <<EOF
{
  "test_timestamp": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")",
  "backup_name": "$BACKUP_NAME",
  "restore_namespace": "$RESTORE_NAMESPACE",
  "original_checksum": "$ORIGINAL_CHECKSUM",
  "restored_checksum": "$RESTORED_CHECKSUM",
  "checksum_match": $CHECKSUM_MATCH,
  "status": "$([ "$CHECKSUM_MATCH" = "true" ] && echo "PASS" || echo "FAIL")"
}
EOF

echo "📊 Report: $EVIDENCE_DIR/report.json"
cat "$EVIDENCE_DIR/report.json" | jq '.'

# Cleanup
kubectl delete namespace "$RESTORE_NAMESPACE" --ignore-not-found=true

exit $([ "$CHECKSUM_MATCH" = "true" ] && echo 0 || echo 1)

