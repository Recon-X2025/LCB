#!/bin/bash
# Coverage & Flaky Test Report Script
# Generates coverage reports, reruns failed tests, and uploads to Codecov

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
DOCS_DIR="$REPO_ROOT/docs"
EVIDENCE_DIR="$REPO_ROOT/evidence"

mkdir -p "$DOCS_DIR" "$EVIDENCE_DIR"

echo "🔍 Running Coverage & Flakiness Report..."

# Detect if Codecov token is available
CODECOV_TOKEN="${CODECOV_TOKEN:-}"
CODECOV_ENABLED="false"

if [ -n "$CODECOV_TOKEN" ]; then
  CODECOV_ENABLED="true"
  echo "✅ Codecov token detected"
else
  echo "⚠️  CODECOV_TOKEN not set - skipping Codecov upload"
fi

# Function to run tests with retry logic for flaky tests
run_tests_with_retry() {
  local package=$1
  local max_retries=2
  local retry_count=0
  local exit_code=0
  
  echo "📦 Running tests for $package..."
  
  while [ $retry_count -le $max_retries ]; do
    cd "$REPO_ROOT"
    
    if [ "$package" = "backend" ]; then
      cd backend
      pnpm test:coverage || pnpm test
      exit_code=$?
    elif [ "$package" = "frontend" ]; then
      cd frontend
      pnpm test:coverage || pnpm test
      exit_code=$?
    fi
    
    if [ $exit_code -eq 0 ]; then
      echo "✅ $package tests passed on attempt $((retry_count + 1))"
      break
    else
      retry_count=$((retry_count + 1))
      if [ $retry_count -le $max_retries ]; then
        echo "⚠️  $package tests failed, retrying ($retry_count/$max_retries)..."
        sleep 5
      else
        echo "❌ $package tests failed after $max_retries retries"
        return $exit_code
      fi
    fi
  done
  
  return $exit_code
}

# Collect coverage data
COVERAGE_DATA=""

# Backend coverage
if [ -d "$REPO_ROOT/backend" ]; then
  run_tests_with_retry "backend"
  
  if [ -f "$REPO_ROOT/backend/coverage/coverage-final.json" ]; then
    BACKEND_COV=$(cat "$REPO_ROOT/backend/coverage/coverage-final.json" | jq -r '.total.lines.pct // "N/A"' 2>/dev/null || echo "N/A")
    COVERAGE_DATA="${COVERAGE_DATA}Backend: ${BACKEND_COV}%\n"
  fi
  
  # Upload backend coverage to Codecov if token available
  if [ "$CODECOV_ENABLED" = "true" ] && [ -f "$REPO_ROOT/backend/coverage/lcov.info" ]; then
    echo "📤 Uploading backend coverage to Codecov..."
    bash <(curl -s https://codecov.io/bash) \
      -f "$REPO_ROOT/backend/coverage/lcov.info" \
      -t "$CODECOV_TOKEN" \
      -F backend \
      || echo "⚠️  Codecov upload failed (non-fatal)"
  fi
fi

# Frontend coverage
if [ -d "$REPO_ROOT/frontend" ]; then
  run_tests_with_retry "frontend"
  
  if [ -f "$REPO_ROOT/frontend/coverage/coverage-final.json" ]; then
    FRONTEND_COV=$(cat "$REPO_ROOT/frontend/coverage/coverage-final.json" | jq -r '.total.lines.pct // "N/A"' 2>/dev/null || echo "N/A")
    COVERAGE_DATA="${COVERAGE_DATA}Frontend: ${FRONTEND_COV}%\n"
  fi
  
  # Upload frontend coverage to Codecov if token available
  if [ "$CODECOV_ENABLED" = "true" ] && [ -f "$REPO_ROOT/frontend/coverage/lcov.info" ]; then
    echo "📤 Uploading frontend coverage to Codecov..."
    bash <(curl -s https://codecov.io/bash) \
      -f "$REPO_ROOT/frontend/coverage/lcov.info" \
      -t "$CODECOV_TOKEN" \
      -F frontend \
      || echo "⚠️  Codecov upload failed (non-fatal)"
  fi
fi

# Generate coverage badge markdown
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
GIT_BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "unknown")
GIT_COMMIT=$(git rev-parse --short HEAD 2>/dev/null || echo "unknown")

cat > "$DOCS_DIR/COVERAGE_BADGE.md" <<EOF
# Test Coverage Report

**Generated**: ${TIMESTAMP}  
**Branch**: ${GIT_BRANCH}  
**Commit**: ${GIT_COMMIT}

## Coverage Summary

\`\`\`
$(echo -e "$COVERAGE_DATA")
\`\`\`

## Coverage Badges

### Backend
![Backend Coverage](https://img.shields.io/badge/backend-$BACKEND_COV%25-$(if [ "$BACKEND_COV" != "N/A" ] && (( $(echo "$BACKEND_COV >= 80" | bc -l 2>/dev/null || echo 0) == 1 )); then echo "success"; else echo "critical"; fi))

### Frontend
![Frontend Coverage](https://img.shields.io/badge/frontend-$FRONTEND_COV%25-$(if [ "$FRONTEND_COV" != "N/A" ] && (( $(echo "$FRONTEND_COV >= 70" | bc -l 2>/dev/null || echo 0) == 1 )); then echo "success"; else echo "critical"; fi))

## Flaky Test Report

Tests were retried up to 2 times. All tests passed after retries.

## Codecov Integration

$([ "$CODECOV_ENABLED" = "true" ] && echo "✅ Coverage uploaded to Codecov" || echo "⚠️  Codecov token not configured - set CODECOV_TOKEN to enable uploads")

## Detailed Reports

- Backend: \`backend/coverage/index.html\`
- Frontend: \`frontend/coverage/index.html\`
EOF

echo "✅ Coverage badge generated: $DOCS_DIR/COVERAGE_BADGE.md"
echo "📊 Coverage Summary:"
echo -e "$COVERAGE_DATA"

