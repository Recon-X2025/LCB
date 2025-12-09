#!/usr/bin/env bash



set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$REPO_ROOT"

mkdir -p artifacts/junit artifacts/coverage evidence/e2e evidence/logs

# Base URL must be configured. Default to localhost

BASE_URL="${BASE_URL:-http://localhost:8080}"

export BASE_URL

export EVIDENCE_DIR="${EVIDENCE_DIR:-evidence/e2e}"

echo "Running API + UI E2E tests against $BASE_URL" | tee evidence/logs/step_e2e_run.log

# 1) Run API tests

python3 -m pytest tests/e2e/test_api.py -q --maxfail=1 --junitxml=artifacts/junit/e2e-api.xml 2>&1 | tee -a evidence/logs/step_e2e_run.log

# 2) Run UI tests via Playwright (ensure playwright installed and browser downloaded)

# install playwright once: python -m pip install playwright pytest-playwright && playwright install

python3 -m pytest tests/e2e/test_ui.py -q --maxfail=1 --junitxml=artifacts/junit/e2e-ui.xml 2>&1 | tee -a evidence/logs/step_e2e_run.log

echo "E2E tests completed" | tee -a evidence/logs/step_e2e_run.log
