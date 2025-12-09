# E2E Test Suite Documentation

## Required Runtime Variables

### BASE_URL (Required)
Base URL of the running application.

**Examples:**
- Local development: `http://localhost:8080`
- KIND cluster node: `http://<kind-node>:<port>`
- Remote deployment: `http://example.com:8080`

**Default:** `http://localhost:8080`

**Usage:**
```bash
# Set environment variable
export BASE_URL=http://localhost:3001

# Or inline
BASE_URL=http://localhost:3001 pytest tests/e2e/test_api.py
```

### EVIDENCE_DIR (Optional)
Directory where test snapshots and response files are stored.

**Default:** `evidence/e2e` (for API tests) or `evidence/e2e/ui` (for UI tests)

**Usage:**
```bash
# Set custom evidence directory
export EVIDENCE_DIR=evidence/e2e/custom

# Or inline
EVIDENCE_DIR=evidence/e2e/custom pytest tests/e2e/test_ui.py
```

## Test Types

### API Tests
- **File:** `tests/e2e/test_api.py`
- **Runner:** `scripts/run_e2e.sh`
- **Evidence:** `evidence/e2e/*.json`
- **Reports:** `artifacts/junit/e2e-api.xml`

### UI Tests (Playwright)
- **File:** `tests/e2e/test_ui.py`
- **Runner:** `scripts/run_e2e.sh`
- **Evidence:** `evidence/e2e/ui/*.png`
- **Reports:** `artifacts/junit/e2e-ui.xml`

### Smoke Tests
- **File:** `tests/smoke/test_smoke.py`
- **Runner:** `scripts/run_smoke.sh`
- **Reports:** `artifacts/junit/smoke-junit.xml`

## Running Tests

### Quick Start
```bash
# Set BASE_URL
export BASE_URL=http://localhost:8080

# Run all E2E tests
bash scripts/run_e2e.sh

# Run smoke tests only
bash scripts/run_smoke.sh
```

### Individual Test Suites
```bash
# API tests only
BASE_URL=http://localhost:8080 pytest tests/e2e/test_api.py

# UI tests only (requires Playwright)
BASE_URL=http://localhost:8080 pytest tests/e2e/test_ui.py

# Smoke tests
BASE_URL=http://localhost:8080 pytest tests/smoke/test_smoke.py
```

### With KIND Cluster
```bash
# Option 1: Port-forwarding (recommended for local testing)
# Ensure kube context is set
kubectl config use-context kind-localcloud-staging

# Start port-forwarding in background
kubectl port-forward svc/localcloud 8080:80 --context kind-localcloud-staging &

# Set BASE_URL to localhost
export BASE_URL=http://localhost:8080

# Run tests
bash scripts/run_e2e.sh

# Stop port-forwarding when done
pkill -f "kubectl port-forward"

# Option 2: Direct node access
# Get cluster node IP and port
kubectl get nodes -o wide
kubectl get services -n default

# Set BASE_URL to cluster endpoint
export BASE_URL=http://<node-ip>:<node-port>
bash scripts/run_e2e.sh
```

## Environment Variable Summary

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `BASE_URL` | ✅ Yes | `http://localhost:8080` | Base URL of the application |
| `EVIDENCE_DIR` | ❌ No | `evidence/e2e` | Directory for test evidence |

## Dependencies

- `pytest` - Test framework
- `pytest-cov` - Coverage reporting
- `requests` - HTTP client for API tests
- `playwright` - Browser automation for UI tests
- `pytest-playwright` - Playwright integration for pytest
- `coverage` - Code coverage tool
- `openpyxl` - Excel file generation

## Installation

```bash
# Install Python dependencies
pip3 install pytest pytest-cov requests playwright pytest-playwright coverage openpyxl

# Install Playwright browsers (one-time)
python3 -m playwright install
```

