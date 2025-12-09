"""
Storage Client
"""

import requests
from typing import Any, List, Optional


class StorageClient:
    """Client for storage operations"""
    
    def __init__(self, base_url: str, headers: dict, tenant: Optional[str] = None):
        self.base_url = base_url
        self.headers = headers
        self.tenant = tenant
    
    def get(self, key: str) -> Any:
        """Get a value from storage"""
        response = requests.get(
            f"{self.base_url}/kv-store/{key}",
            headers=self.headers
        )
        response.raise_for_status()
        data = response.json()
        return data.get('value')
    
    def set(self, key: str, value: Any) -> None:
        """Set a value in storage"""
        response = requests.post(
            f"{self.base_url}/kv-store/{key}",
            headers=self.headers,
            json={'value': value}
        )
        response.raise_for_status()
    
    def delete(self, key: str) -> None:
        """Delete a key from storage"""
        response = requests.delete(
            f"{self.base_url}/kv-store/{key}",
            headers=self.headers
        )
        response.raise_for_status()
    
    def list(self, prefix: str = '') -> List[str]:
        """List keys with optional prefix"""
        params = {'prefix': prefix} if prefix else {}
        response = requests.get(
            f"{self.base_url}/kv-store",
            headers=self.headers,
            params=params
        )
        response.raise_for_status()
        data = response.json()
        return data.get('keys', [])
    
    def has(self, key: str) -> bool:
        """Check if a key exists"""
        try:
            self.get(key)
            return True
        except:
            return False

