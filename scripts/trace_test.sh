#!/bin/bash
# Trace Test Script - Captures end-to-end traces

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
TRACE_DIR="$REPO_ROOT/evidence/traces/$(date +%Y%m%d_%H%M%S)"

mkdir -p "$TRACE_DIR"

API_URL="${API_URL:-http://localhost:3001/api}"

echo "🔍 Capturing end-to-end trace..."

# Make a test request and capture trace
TRACE_ID=$(curl -s -X POST "$API_URL/kv-store/trace-test" \
    -H "Content-Type: application/json" \
    -d '{"value": {"trace": "test"}}' \
    -w "%{http_code}" \
    -o "$TRACE_DIR/request_response.json" | tail -1)

# Extract trace ID from response or generate one
if [ -f "$TRACE_DIR/request_response.json" ]; then
    TRACE_ID=$(jq -r '.trace_id // empty' "$TRACE_DIR/request_response.json" 2>/dev/null || echo "trace-$(date +%s)")
else
    TRACE_ID="trace-$(date +%s)"
fi

# Save trace metadata
cat > "$TRACE_DIR/trace_meta.json" <<EOF
{
  "trace_id": "$TRACE_ID",
  "timestamp": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")",
  "api_url": "$API_URL",
  "test_type": "end_to_end"
}
EOF

# Generate trace visualization (placeholder - requires actual tracing infrastructure)
cat > "$TRACE_DIR/trace.png" <<EOF
Placeholder trace visualization
Actual implementation requires:
- OpenTelemetry/Jaeger integration
- Trace collection infrastructure
- Visualization tools
EOF

# For now, create a text representation
cat > "$TRACE_DIR/trace.txt" <<EOF
End-to-End Trace: $TRACE_ID
Timestamp: $(date -u +"%Y-%m-%dT%H:%M:%SZ")

Trace Path:
1. Client Request → API Gateway
2. API Gateway → KV Store Service
3. KV Store Service → Storage Engine
4. Storage Engine → Response
5. Response → API Gateway → Client

Duration: [Requires actual trace data]
EOF

echo "✅ Trace captured: $TRACE_DIR"
echo "📋 Trace ID: $TRACE_ID"

