"""
E2E Tests for KV Store
Tests KV operations against KIND cluster localcloud-staging
"""
import pytest
import requests
import time
import os

# Configuration
BASE_URL = os.getenv("CIB_API_URL", "http://localhost:3001/api")
KIND_CLUSTER = os.getenv("KIND_CLUSTER_NAME", "localcloud-staging")
TIMEOUT = 30


@pytest.fixture(scope="session")
def api_base():
    """Get API base URL"""
    return BASE_URL


@pytest.fixture(scope="session")
def auth_headers():
    """Get authentication headers (placeholder - implement based on your auth)"""
    # TODO: Implement actual authentication
    token = os.getenv("CIB_AUTH_TOKEN", "")
    if token:
        return {"Authorization": f"Bearer {token}"}
    return {}


@pytest.fixture(autouse=True)
def wait_for_service(api_base):
    """Wait for service to be ready"""
    max_attempts = 30
    for _ in range(max_attempts):
        try:
            resp = requests.get(f"{api_base.replace('/api', '')}/health", timeout=5)
            if resp.status_code == 200:
                return
        except requests.RequestException:
            pass
        time.sleep(1)
    pytest.fail("Service not ready after 30 seconds")


class TestKVStore:
    """KV Store E2E Tests"""

    def test_kv_create_read(self, api_base, auth_headers):
        """Test creating and reading a KV entry"""
        key = f"test-key-{int(time.time())}"
        value = {"data": "test-value", "timestamp": time.time()}
        
        # Create
        resp = requests.post(
            f"{api_base}/kv-store/{key}",
            json={"value": value},
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code in [200, 201], f"Create failed: {resp.text}"
        
        # Read
        resp = requests.get(
            f"{api_base}/kv-store/{key}",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code == 200, f"Read failed: {resp.text}"
        data = resp.json()
        assert data.get("value", {}).get("data") == value["data"]

    def test_kv_update(self, api_base, auth_headers):
        """Test updating a KV entry"""
        key = f"test-update-{int(time.time())}"
        value1 = {"version": 1}
        value2 = {"version": 2}
        
        # Create
        requests.post(
            f"{api_base}/kv-store/{key}",
            json={"value": value1},
            headers=auth_headers,
            timeout=TIMEOUT
        )
        
        # Update
        resp = requests.put(
            f"{api_base}/kv-store/{key}",
            json={"value": value2},
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code in [200, 204], f"Update failed: {resp.text}"
        
        # Verify
        resp = requests.get(
            f"{api_base}/kv-store/{key}",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.json().get("value", {}).get("version") == 2

    def test_kv_delete(self, api_base, auth_headers):
        """Test deleting a KV entry"""
        key = f"test-delete-{int(time.time())}"
        
        # Create
        requests.post(
            f"{api_base}/kv-store/{key}",
            json={"value": {"test": True}},
            headers=auth_headers,
            timeout=TIMEOUT
        )
        
        # Delete
        resp = requests.delete(
            f"{api_base}/kv-store/{key}",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code in [200, 204], f"Delete failed: {resp.text}"
        
        # Verify deleted
        resp = requests.get(
            f"{api_base}/kv-store/{key}",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code == 404

    def test_kv_list(self, api_base, auth_headers):
        """Test listing KV entries"""
        # Create a few entries
        for i in range(3):
            key = f"list-test-{i}-{int(time.time())}"
            requests.post(
                f"{api_base}/kv-store/{key}",
                json={"value": {"index": i}},
                headers=auth_headers,
                timeout=TIMEOUT
            )
        
        # List
        resp = requests.get(
            f"{api_base}/kv-store",
            headers=auth_headers,
            timeout=TIMEOUT,
            params={"prefix": "list-test-"}
        )
        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data, (list, dict))
        # Should have at least our test entries
        assert len(data) >= 3

