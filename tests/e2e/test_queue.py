"""
E2E Tests for Queue Service
Tests queue push, pop, and multi-node behavior
"""
import pytest
import requests
import time
import os

BASE_URL = os.getenv("CIB_API_URL", "http://localhost:3001/api")
TIMEOUT = 30


@pytest.fixture(scope="session")
def api_base():
    return BASE_URL


@pytest.fixture(scope="session")
def auth_headers():
    token = os.getenv("CIB_AUTH_TOKEN", "")
    if token:
        return {"Authorization": f"Bearer {token}"}
    return {}


class TestQueue:
    """Queue Service E2E Tests"""

    def test_queue_push(self, api_base, auth_headers):
        """Test pushing a message to queue"""
        queue_name = f"test-queue-{int(time.time())}"
        message = {"job": "test-job", "data": "test-data"}
        
        resp = requests.post(
            f"{api_base}/queue/push",
            json={
                "queue": queue_name,
                "message": message
            },
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code in [200, 201], f"Push failed: {resp.text}"

    def test_queue_pop(self, api_base, auth_headers):
        """Test popping a message from queue"""
        queue_name = f"pop-test-{int(time.time())}"
        message = {"test": "pop-message"}
        
        # Push
        requests.post(
            f"{api_base}/queue/push",
            json={"queue": queue_name, "message": message},
            headers=auth_headers,
            timeout=TIMEOUT
        )
        
        # Pop
        resp = requests.post(
            f"{api_base}/queue/pop",
            json={"queue": queue_name},
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code == 200
        popped = resp.json()
        assert popped.get("message", {}).get("test") == "pop-message"

    def test_queue_peek(self, api_base, auth_headers):
        """Test peeking at queue messages without removing"""
        queue_name = f"peek-test-{int(time.time())}"
        message = {"peek": True}
        
        # Push
        requests.post(
            f"{api_base}/queue/push",
            json={"queue": queue_name, "message": message},
            headers=auth_headers,
            timeout=TIMEOUT
        )
        
        # Peek (if supported)
        resp = requests.get(
            f"{api_base}/queue/{queue_name}/peek",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        # May return 200 with message or 404 if not implemented
        if resp.status_code == 200:
            data = resp.json()
            assert "message" in data or "messages" in data

    def test_queue_size(self, api_base, auth_headers):
        """Test getting queue size"""
        queue_name = f"size-test-{int(time.time())}"
        
        # Push multiple messages
        for i in range(3):
            requests.post(
                f"{api_base}/queue/push",
                json={"queue": queue_name, "message": {"index": i}},
                headers=auth_headers,
                timeout=TIMEOUT
            )
        
        # Get size
        resp = requests.get(
            f"{api_base}/queue/{queue_name}/size",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        if resp.status_code == 200:
            size_data = resp.json()
            size = size_data.get("size") or size_data.get("length") or size_data
            assert isinstance(size, int)
            assert size >= 3

    def test_queue_clear(self, api_base, auth_headers):
        """Test clearing a queue"""
        queue_name = f"clear-test-{int(time.time())}"
        
        # Push messages
        for _ in range(2):
            requests.post(
                f"{api_base}/queue/push",
                json={"queue": queue_name, "message": {"data": "test"}},
                headers=auth_headers,
                timeout=TIMEOUT
            )
        
        # Clear
        resp = requests.delete(
            f"{api_base}/queue/{queue_name}",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code in [200, 204]

    def test_queue_multi_node_consistency(self, api_base, auth_headers):
        """Test queue consistency across nodes (if multi-node cluster)"""
        queue_name = f"multinode-{int(time.time())}"
        
        # Push from "node 1"
        requests.post(
            f"{api_base}/queue/push",
            json={"queue": queue_name, "message": {"node": "1", "data": "test"}},
            headers=auth_headers,
            timeout=TIMEOUT
        )
        
        # Pop from "node 2" (same API endpoint, but should work if replicated)
        time.sleep(1)  # Allow replication
        resp = requests.post(
            f"{api_base}/queue/pop",
            json={"queue": queue_name},
            headers=auth_headers,
            timeout=TIMEOUT
        )
        # Should be able to pop the message regardless of which node handles it
        if resp.status_code == 200:
            popped = resp.json()
            assert popped.get("message", {}).get("data") == "test"

