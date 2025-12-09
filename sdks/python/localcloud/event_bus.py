"""
Event Bus Client
"""

import requests
from typing import Any, List, Optional, Dict


class EventBusClient:
    """Client for event bus operations"""
    
    def __init__(self, base_url: str, headers: dict, tenant: Optional[str] = None):
        self.base_url = base_url
        self.headers = headers
        self.tenant = tenant
    
    def publish(self, topic: str, event: str, data: Dict[str, Any] = None) -> Any:
        """Publish an event"""
        if data is None:
            data = {}
        
        response = requests.post(
            f"{self.base_url}/event-bus/{topic}/publish",
            headers=self.headers,
            json={'event': event, 'data': data}
        )
        response.raise_for_status()
        return response.json()
    
    def subscribe(self, topic: str, since: Optional[str] = None) -> List[Any]:
        """Subscribe to events (polling)"""
        params = {'since': since} if since else {}
        response = requests.get(
            f"{self.base_url}/event-bus/{topic}/subscribe",
            headers=self.headers,
            params=params
        )
        response.raise_for_status()
        data = response.json()
        return data.get('events', [])
    
    def history(self, topic: str, limit: int = 100) -> List[Any]:
        """Get event history"""
        response = requests.get(
            f"{self.base_url}/event-bus/{topic}/history",
            headers=self.headers,
            params={'limit': limit}
        )
        response.raise_for_status()
        data = response.json()
        return data.get('events', [])

