#!/bin/bash
# Run E2E Tests and Generate Report

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
EVIDENCE_DIR="$REPO_ROOT/evidence/e2e"
TESTS_DIR="$REPO_ROOT/tests/e2e"

mkdir -p "$EVIDENCE_DIR"

echo "🧪 Running E2E Tests..."

# Check if pytest is installed
if ! command -v pytest &> /dev/null; then
    echo "⚠️  pytest not found. Installing..."
    pip install pytest pytest-xdist requests pytest-html pytest-json-report
fi

# Set default API URL if not set
export CIB_API_URL="${CIB_API_URL:-http://localhost:3001/api}"
export KIND_CLUSTER_NAME="${KIND_CLUSTER_NAME:-localcloud-staging}"

echo "📡 API URL: $CIB_API_URL"
echo "🏗️  KIND Cluster: $KIND_CLUSTER_NAME"

# Run tests with JUnit XML output
pytest "$TESTS_DIR" \
    -v \
    --junitxml="$EVIDENCE_DIR/e2e-report.xml" \
    --json-report \
    --json-report-file="$EVIDENCE_DIR/e2e-report.json" \
    --html="$EVIDENCE_DIR/e2e-report.html" \
    --self-contained-html \
    -m "not slow" || EXIT_CODE=$?

# Set exit code if tests failed
if [ -z "${EXIT_CODE:-}" ]; then
    EXIT_CODE=0
fi

echo "📊 Test Report: $EVIDENCE_DIR/e2e-report.xml"
echo "📄 HTML Report: $EVIDENCE_DIR/e2e-report.html"

if [ $EXIT_CODE -eq 0 ]; then
    echo "✅ All E2E tests passed"
else
    echo "❌ Some E2E tests failed"
fi

exit $EXIT_CODE

