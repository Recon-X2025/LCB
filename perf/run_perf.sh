#!/bin/bash
# Run Performance Tests with k6

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PERF_DIR="$REPO_ROOT/perf"
REPORTS_DIR="$PERF_DIR/reports"
TESTS_DIR="$PERF_DIR/tests"

mkdir -p "$REPORTS_DIR"

API_URL="${API_URL:-http://localhost:3001/api}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "🚀 Running Performance Tests..."
echo "API URL: $API_URL"

# Check if k6 is installed
if ! command -v k6 &> /dev/null; then
    echo "❌ k6 not installed. Install from: https://k6.io/docs/getting-started/installation/"
    exit 1
fi

# Run KV read test
echo "📊 Running KV read performance test..."
k6 run \
  --env API_URL="$API_URL" \
  --out json="$REPORTS_DIR/kv_read_${TIMESTAMP}.json" \
  "$TESTS_DIR/kv_read.js" || true

# Run file upload test
echo "📊 Running file upload performance test..."
k6 run \
  --env API_URL="$API_URL" \
  --out json="$REPORTS_DIR/file_upload_${TIMESTAMP}.json" \
  "$TESTS_DIR/file_upload.js" || true

# Run function invoke test
echo "📊 Running function invoke performance test..."
k6 run \
  --env API_URL="$API_URL" \
  --out json="$REPORTS_DIR/function_invoke_${TIMESTAMP}.json" \
  "$TESTS_DIR/function_invoke.js" || true

# Generate HTML report
echo "📄 Generating HTML report..."
cat > "$REPORTS_DIR/report_${TIMESTAMP}.html" <<EOF
<!DOCTYPE html>
<html>
<head>
    <title>Performance Test Report - $TIMESTAMP</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        h1 { color: #333; }
        .metric { margin: 20px 0; padding: 15px; background: #f5f5f5; border-radius: 5px; }
        .metric h2 { margin-top: 0; }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 10px; text-align: left; border-bottom: 1px solid #ddd; }
        th { background-color: #4CAF50; color: white; }
    </style>
</head>
<body>
    <h1>Performance Test Report</h1>
    <p><strong>Generated:</strong> $(date)</p>
    <p><strong>API URL:</strong> $API_URL</p>
    
    <div class="metric">
        <h2>Test Results</h2>
        <p>Individual test reports:</p>
        <ul>
            <li><a href="kv_read_${TIMESTAMP}.json">KV Read Test (JSON)</a></li>
            <li><a href="file_upload_${TIMESTAMP}.json">File Upload Test (JSON)</a></li>
            <li><a href="function_invoke_${TIMESTAMP}.json">Function Invoke Test (JSON)</a></li>
        </ul>
    </div>
    
    <div class="metric">
        <h2>Metrics Summary</h2>
        <p>View JSON files for detailed metrics. Key metrics to review:</p>
        <ul>
            <li>P95 latency</li>
            <li>Request rate</li>
            <li>Error rate</li>
            <li>Throughput</li>
        </ul>
    </div>
</body>
</html>
EOF

echo "✅ Performance tests completed"
echo "📊 Reports: $REPORTS_DIR/report_${TIMESTAMP}.html"

