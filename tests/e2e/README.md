# E2E Test Harness

End-to-end tests for Cloud in a Box using pytest and requests.

## Prerequisites

```bash
pip install pytest pytest-xdist requests
```

## Configuration

Set environment variables:

```bash
export CIB_API_URL="http://localhost:3001/api"
export KIND_CLUSTER_NAME="localcloud-staging"
export CIB_AUTH_TOKEN="your-token"  # Optional
```

## Running Tests

### Individual Test Files

```bash
# KV Store tests
pytest tests/e2e/test_kv.py -v

# File Storage tests
pytest tests/e2e/test_file_storage.py -v

# Function Runtime tests
pytest tests/e2e/test_functions.py -v

# Queue tests
pytest tests/e2e/test_queue.py -v
```

### All E2E Tests

```bash
pytest tests/e2e/ -v
```

### With Parallel Execution

```bash
pytest tests/e2e/ -v -n auto
```

## Test Structure

- `test_kv.py`: KV store operations (create, read, update, delete, list)
- `test_file_storage.py`: File upload, download, delete, list operations
- `test_functions.py`: Function deployment, invocation, lifecycle
- `test_queue.py`: Queue push, pop, peek, size, multi-node consistency

## Test Reports

Tests generate JUnit XML reports in `evidence/e2e/e2e-report.xml` when run via `scripts/run_e2e.sh`.

## KIND Cluster Testing

Tests are designed to run against a KIND cluster named `localcloud-staging`. Ensure the cluster is running and accessible:

```bash
kubectl cluster-info --context kind-localcloud-staging
```

## Troubleshooting

1. **Service not ready**: Tests wait up to 30 seconds for service health. Check cluster status.
2. **Authentication errors**: Set `CIB_AUTH_TOKEN` if authentication is required.
3. **Timeout errors**: Increase `TIMEOUT` values in test files for slow clusters.
4. **Connection refused**: Verify `CIB_API_URL` points to correct endpoint.

