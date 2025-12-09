"""
E2E Tests for File Storage
Tests file upload, download, and management operations
"""
import pytest
import requests
import time
import os
import io
import hashlib

BASE_URL = os.getenv("CIB_API_URL", "http://localhost:3001/api")
TIMEOUT = 60  # Longer timeout for file operations


@pytest.fixture(scope="session")
def api_base():
    return BASE_URL


@pytest.fixture(scope="session")
def auth_headers():
    token = os.getenv("CIB_AUTH_TOKEN", "")
    if token:
        return {"Authorization": f"Bearer {token}"}
    return {}


class TestFileStorage:
    """File Storage E2E Tests"""

    def test_file_upload(self, api_base, auth_headers):
        """Test uploading a file"""
        filename = f"test-{int(time.time())}.txt"
        content = b"Hello, Cloud in a Box!"
        content_hash = hashlib.sha256(content).hexdigest()
        
        # Upload
        files = {"file": (filename, io.BytesIO(content), "text/plain")}
        resp = requests.post(
            f"{api_base}/files/upload",
            files=files,
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code in [200, 201], f"Upload failed: {resp.text}"
        upload_data = resp.json()
        file_id = upload_data.get("id") or upload_data.get("path") or filename
        
        # Verify file exists
        resp = requests.get(
            f"{api_base}/files/{file_id}",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code == 200

    def test_file_download(self, api_base, auth_headers):
        """Test downloading a file"""
        filename = f"download-test-{int(time.time())}.txt"
        content = b"Download test content"
        content_hash = hashlib.sha256(content).hexdigest()
        
        # Upload
        files = {"file": (filename, io.BytesIO(content), "text/plain")}
        upload_resp = requests.post(
            f"{api_base}/files/upload",
            files=files,
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert upload_resp.status_code in [200, 201]
        file_id = upload_resp.json().get("id") or upload_resp.json().get("path") or filename
        
        # Download
        download_resp = requests.get(
            f"{api_base}/files/{file_id}/download",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert download_resp.status_code == 200
        downloaded_content = download_resp.content
        assert downloaded_content == content

    def test_file_delete(self, api_base, auth_headers):
        """Test deleting a file"""
        filename = f"delete-test-{int(time.time())}.txt"
        content = b"Delete test"
        
        # Upload
        files = {"file": (filename, io.BytesIO(content), "text/plain")}
        upload_resp = requests.post(
            f"{api_base}/files/upload",
            files=files,
            headers=auth_headers,
            timeout=TIMEOUT
        )
        file_id = upload_resp.json().get("id") or upload_resp.json().get("path") or filename
        
        # Delete
        delete_resp = requests.delete(
            f"{api_base}/files/{file_id}",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert delete_resp.status_code in [200, 204]
        
        # Verify deleted
        verify_resp = requests.get(
            f"{api_base}/files/{file_id}",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert verify_resp.status_code == 404

    def test_file_list(self, api_base, auth_headers):
        """Test listing files"""
        # Upload a test file
        filename = f"list-test-{int(time.time())}.txt"
        files = {"file": (filename, io.BytesIO(b"List test"), "text/plain")}
        requests.post(
            f"{api_base}/files/upload",
            files=files,
            headers=auth_headers,
            timeout=TIMEOUT
        )
        
        # List files
        resp = requests.get(
            f"{api_base}/files",
            headers=auth_headers,
            timeout=TIMEOUT
        )
        assert resp.status_code == 200
        file_list = resp.json()
        assert isinstance(file_list, (list, dict))

    def test_large_file_upload(self, api_base, auth_headers):
        """Test uploading a larger file (1MB)"""
        filename = f"large-{int(time.time())}.bin"
        # Generate 1MB of data
        content = b"X" * (1024 * 1024)
        
        files = {"file": (filename, io.BytesIO(content), "application/octet-stream")}
        resp = requests.post(
            f"{api_base}/files/upload",
            files=files,
            headers=auth_headers,
            timeout=TIMEOUT * 2  # Longer timeout for large files
        )
        assert resp.status_code in [200, 201], "Large file upload failed"

