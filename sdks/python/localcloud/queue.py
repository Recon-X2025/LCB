"""
Queue Client
"""

import requests
from typing import Any, Optional


class QueueClient:
    """Client for queue operations"""
    
    def __init__(self, base_url: str, headers: dict, tenant: Optional[str] = None):
        self.base_url = base_url
        self.headers = headers
        self.tenant = tenant
    
    def enqueue(self, queue_name: str, message: Any, priority: int = 0) -> Any:
        """Enqueue a message"""
        response = requests.post(
            f"{self.base_url}/queue/{queue_name}/enqueue",
            headers=self.headers,
            json={'message': message, 'priority': priority}
        )
        response.raise_for_status()
        return response.json()
    
    def dequeue(self, queue_name: str) -> Any:
        """Dequeue a message"""
        response = requests.post(
            f"{self.base_url}/queue/{queue_name}/dequeue",
            headers=self.headers
        )
        response.raise_for_status()
        data = response.json()
        return data.get('message')
    
    def peek(self, queue_name: str) -> Any:
        """Peek at the next message without removing it"""
        response = requests.get(
            f"{self.base_url}/queue/{queue_name}/peek",
            headers=self.headers
        )
        response.raise_for_status()
        data = response.json()
        return data.get('message')
    
    def size(self, queue_name: str) -> int:
        """Get queue size"""
        response = requests.get(
            f"{self.base_url}/queue/{queue_name}/size",
            headers=self.headers
        )
        response.raise_for_status()
        data = response.json()
        return data.get('size', 0)

