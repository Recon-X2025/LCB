"""
Main SDK Client
"""

from .storage import StorageClient
from .queue import QueueClient
from .event_bus import EventBusClient
from .auth import AuthClient
from .function import FunctionClient


class LocalCloudSDK:
    """Main SDK Client for Local Cloud in a Box"""
    
    def __init__(self, base_url: str = "http://localhost:3001/api", api_key: str = None, tenant: str = None):
        self.base_url = base_url
        self.headers = {
            'Content-Type': 'application/json'
        }
        
        if api_key:
            self.headers['Authorization'] = f'Bearer {api_key}'
        
        self.tenant = tenant
        
        # Initialize clients
        self.storage = StorageClient(base_url, self.headers, tenant)
        self.queue = QueueClient(base_url, self.headers, tenant)
        self.event_bus = EventBusClient(base_url, self.headers, tenant)
        self.auth = AuthClient(base_url, self.headers)
        self.functions = FunctionClient(base_url, self.headers, tenant)

