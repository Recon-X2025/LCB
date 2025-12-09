#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$REPO_ROOT"

mkdir -p artifacts/junit evidence/logs

BASE_URL="${BASE_URL:-http://localhost:8080}"

export BASE_URL



echo "Running smoke tests against $BASE_URL" | tee evidence/logs/step_smoke_run.log

python3 -m pytest tests/smoke/test_smoke.py -q --maxfail=1 --junitxml=artifacts/junit/smoke-junit.xml 2>&1 | tee -a evidence/logs/step_smoke_run.log

echo "Smoke tests complete" | tee -a evidence/logs/step_smoke_run.log

