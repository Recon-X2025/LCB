"""
Function Client
"""

import requests
from typing import Any, Dict, Optional


class FunctionClient:
    """Client for function operations"""
    
    def __init__(self, base_url: str, headers: dict, tenant: Optional[str] = None):
        self.base_url = base_url
        self.headers = headers
        self.tenant = tenant
    
    def invoke(self, function_name: str, params: Dict[str, Any] = None) -> Any:
        """Invoke a function"""
        if params is None:
            params = {}
        
        response = requests.post(
            f"{self.base_url}/function-runner/{function_name}/execute",
            headers=self.headers,
            json={'params': params}
        )
        response.raise_for_status()
        data = response.json()
        return data.get('result')
    
    def register(self, name: str, code: str, runtime: str = 'nodejs') -> None:
        """Register a function"""
        response = requests.post(
            f"{self.base_url}/function-runner/register",
            headers=self.headers,
            json={'name': name, 'code': code, 'runtime': runtime}
        )
        response.raise_for_status()
    
    def get(self, function_name: str) -> Dict[str, Any]:
        """Get function info"""
        response = requests.get(
            f"{self.base_url}/function-runner/{function_name}",
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()
    
    def delete(self, function_name: str) -> None:
        """Delete a function"""
        response = requests.delete(
            f"{self.base_url}/function-runner/{function_name}",
            headers=self.headers
        )
        response.raise_for_status()

