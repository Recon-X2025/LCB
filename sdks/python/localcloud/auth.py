"""
Auth Client
"""

import requests
from typing import Optional, Dict, Any


class AuthClient:
    """Client for authentication operations"""
    
    def __init__(self, base_url: str, headers: dict):
        self.base_url = base_url
        self.headers = headers
        self.token: Optional[str] = None
    
    def login(self, username: str, password: str, tenant: str = 'default', totp_token: Optional[str] = None) -> Dict[str, Any]:
        """Login and get authentication token"""
        payload = {
            'username': username,
            'password': password,
            'tenant': tenant
        }
        
        if totp_token:
            payload['totpToken'] = totp_token
        
        response = requests.post(
            f"{self.base_url}/auth/login",
            headers=self.headers,
            json=payload
        )
        response.raise_for_status()
        data = response.json()
        self.token = data.get('token')
        if self.token:
            self.headers['Authorization'] = f'Bearer {self.token}'
        return data
    
    def logout(self) -> None:
        """Logout"""
        response = requests.post(
            f"{self.base_url}/auth/logout",
            headers=self.headers
        )
        response.raise_for_status()
        self.token = None
        if 'Authorization' in self.headers:
            del self.headers['Authorization']
    
    def me(self) -> Dict[str, Any]:
        """Get current user info"""
        response = requests.get(
            f"{self.base_url}/auth/me",
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()
    
    def set_token(self, token: str) -> None:
        """Set authentication token"""
        self.token = token
        self.headers['Authorization'] = f'Bearer {token}'
    
    def get_token(self) -> Optional[str]:
        """Get current token"""
        return self.token

