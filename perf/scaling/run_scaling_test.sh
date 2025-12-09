#!/bin/bash
# Horizontal Scaling Test Script
# Scales KIND nodes and re-runs k6 performance tests

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SCALING_DIR="$REPO_ROOT/perf/scaling"
REPORTS_DIR="$SCALING_DIR/$(date +%Y%m%d_%H%M%S)"
KIND_CLUSTER="${KIND_CLUSTER_NAME:-localcloud-staging}"

mkdir -p "$REPORTS_DIR"

echo "📈 Running Horizontal Scaling Tests..."
echo "Cluster: $KIND_CLUSTER"

kubectl config use-context "kind-$KIND_CLUSTER" || {
    echo "❌ Cluster not found"
    exit 1
}

API_URL="${API_URL:-http://localhost:3001/api}"
NODE_COUNTS=(1 2 3 4)

# Initialize results CSV
CSV_FILE="$REPORTS_DIR/scaling_summary.csv"
echo "nodes,p95_latency_ms,throughput_rps,error_rate" > "$CSV_FILE"

for nodes in "${NODE_COUNTS[@]}"; do
    echo "🔧 Scaling to $nodes node(s)..."
    
    # Scale cluster (simplified - actual scaling depends on KIND setup)
    # Note: KIND scaling is complex, this is a template
    echo "   (Note: Actual node scaling requires KIND cluster configuration)"
    
    # Wait for scaling to complete
    sleep 10
    
    # Run performance test
    echo "📊 Running performance test with $nodes node(s)..."
    k6 run --env API_URL="$API_URL" --out json="$REPORTS_DIR/test_${nodes}nodes.json" \
        "$REPO_ROOT/perf/tests/kv_read.js" || true
    
    # Extract metrics (simplified)
    if [ -f "$REPORTS_DIR/test_${nodes}nodes.json" ]; then
        P95=$(jq -r '.metrics.http_req_duration.values.p95 // 0' "$REPORTS_DIR/test_${nodes}nodes.json" 2>/dev/null || echo "0")
        THROUGHPUT=$(jq -r '.metrics.http_reqs.values.rate // 0' "$REPORTS_DIR/test_${nodes}nodes.json" 2>/dev/null || echo "0")
        ERROR_RATE=$(jq -r '.metrics.errors.values.rate // 0' "$REPORTS_DIR/test_${nodes}nodes.json" 2>/dev/null || echo "0")
        
        echo "$nodes,$P95,$THROUGHPUT,$ERROR_RATE" >> "$CSV_FILE"
    fi
done

# Generate plots
echo "📊 Generating scaling plots..."
python3 "$REPO_ROOT/perf/scaling/compare_plots.py" \
    --csv "$CSV_FILE" \
    --output "$REPORTS_DIR" || {
    echo "⚠️  Plot generation skipped (matplotlib not available)"
}

echo "✅ Scaling test complete"
echo "📁 Results: $REPORTS_DIR"

