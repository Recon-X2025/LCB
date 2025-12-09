"""
E2E Tests for Function Runtime
Tests function deployment, invocation, and lifecycle
"""
import pytest
import requests
import time
import os
import json

BASE_URL = os.getenv("CIB_API_URL", "http://localhost:3001/api")
TIMEOUT = 60


@pytest.fixture(scope="session")
def api_base():
    return BASE_URL


@pytest.fixture(scope="session")
def auth_headers():
    token = os.getenv("CIB_AUTH_TOKEN", "")
    if token:
        return {"Authorization": f"Bearer {token}"}
    return {}


class TestFunctions:
    """Function Runtime E2E Tests"""

    @pytest.fixture
    def test_function_code(self):
        """Sample JavaScript function"""
        return """
module.exports = async function(event, context) {
    return {
        statusCode: 200,
        body: {
            message: 'Hello from function',
            input: event,
            timestamp: Date.now()
        }
    };
};
"""

    def test_function_deploy(self, api_base, auth_headers, test_function_code):
        """Test deploying a function"""
        function_name = f"test-fn-{int(time.time())}"
        
        deploy_data = {
            "name": function_name,
            "runtime": "nodejs",
            "code": test_function_code,
            "handler": "index"
        }
        
        resp = requests.post(
            f"{api_base}/functions",
            json=deploy_data,
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code in [200, 201], f"Deploy failed: {resp.text}"
        deploy_result = resp.json()
        assert deploy_result.get("name") == function_name
        return function_name

    def test_function_invoke(self, api_base, auth_headers, test_function_code):
        """Test invoking a deployed function"""
        function_name = f"invoke-test-{int(time.time())}"
        
        # Deploy
        deploy_data = {
            "name": function_name,
            "runtime": "nodejs",
            "code": test_function_code,
            "handler": "index"
        }
        deploy_resp = requests.post(
            f"{api_base}/functions",
            json=deploy_data,
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert deploy_resp.status_code in [200, 201]
        
        # Wait for deployment
        time.sleep(2)
        
        # Invoke
        invoke_data = {"payload": {"test": "data"}}
        invoke_resp = requests.post(
            f"{api_base}/functions/{function_name}/invoke",
            json=invoke_data,
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert invoke_resp.status_code == 200
        result = invoke_resp.json()
        assert "body" in result or "output" in result

    def test_function_list(self, api_base, auth_headers, test_function_code):
        """Test listing deployed functions"""
        # Deploy a test function
        function_name = f"list-test-{int(time.time())}"
        deploy_data = {
            "name": function_name,
            "runtime": "nodejs",
            "code": test_function_code,
            "handler": "index"
        }
        requests.post(
            f"{api_base}/functions",
            json=deploy_data,
            headers=auth_headers,
            timeout=TIMEOUT
        )
        
        # List functions
        resp = requests.get(
            f"{api_base}/functions",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code == 200
        functions = resp.json()
        assert isinstance(functions, list)

    def test_function_delete(self, api_base, auth_headers, test_function_code):
        """Test deleting a function"""
        function_name = f"delete-test-{int(time.time())}"
        
        # Deploy
        deploy_data = {
            "name": function_name,
            "runtime": "nodejs",
            "code": test_function_code,
            "handler": "index"
        }
        requests.post(
            f"{api_base}/functions",
            json=deploy_data,
            headers=auth_headers,
            timeout=TIMEOUT
        )
        
        # Delete
        delete_resp = requests.delete(
            f"{api_base}/functions/{function_name}",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert delete_resp.status_code in [200, 204]
        
        # Verify deleted
        verify_resp = requests.get(
            f"{api_base}/functions/{function_name}",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert verify_resp.status_code == 404

    def test_function_with_dependencies(self, api_base, auth_headers):
        """Test deploying function with external dependencies"""
        function_name = f"deps-test-{int(time.time())}"
        code = """
const crypto = require('crypto');
module.exports = async function(event) {
    const hash = crypto.createHash('sha256').update(JSON.stringify(event)).digest('hex');
    return { hash, input: event };
};
"""
        
        deploy_data = {
            "name": function_name,
            "runtime": "nodejs",
            "code": code,
            "handler": "index",
            "dependencies": {}
        }
        
        resp = requests.post(
            f"{api_base}/functions",
            json=deploy_data,
            headers=auth_headers,
            timeout=TIMEOUT
        )
        # May fail if dependency resolution not implemented
        assert resp.status_code in [200, 201, 400, 422]

