# Local Cloud in a Box - Python SDK

Python SDK for Local Cloud in a Box.

## Installation

```bash
pip install localcloud-sdk-python
```

## Usage

```python
from localcloud import LocalCloudSDK

# Initialize SDK
sdk = LocalCloudSDK(
    base_url='http://localhost:3001/api',
    api_key='your-api-key',
    tenant='default'
)

# Authenticate
sdk.auth.login(username='user', password='pass')

# Storage operations
sdk.storage.set('my-key', {'value': 'data'})
value = sdk.storage.get('my-key')
sdk.storage.delete('my-key')

# Queue operations
sdk.queue.enqueue('my-queue', {'message': 'hello'})
message = sdk.queue.dequeue('my-queue')

# Event bus operations
sdk.event_bus.publish('my-topic', 'event-name', {'data': 'value'})
events = sdk.event_bus.subscribe('my-topic')

# Function invocation
result = sdk.functions.invoke('my-function', {'param': 'value'})
```

## API Reference

### StorageClient

- `get(key: str) -> Any`
- `set(key: str, value: Any) -> None`
- `delete(key: str) -> None`
- `list(prefix: str = '') -> List[str]`
- `has(key: str) -> bool`

### QueueClient

- `enqueue(queue_name: str, message: Any, priority: int = 0) -> Any`
- `dequeue(queue_name: str) -> Any`
- `peek(queue_name: str) -> Any`
- `size(queue_name: str) -> int`

### EventBusClient

- `publish(topic: str, event: str, data: Dict = None) -> Any`
- `subscribe(topic: str, since: str = None) -> List[Any]`
- `history(topic: str, limit: int = 100) -> List[Any]`

### AuthClient

- `login(username: str, password: str, tenant: str = 'default', totp_token: str = None) -> Dict`
- `logout() -> None`
- `me() -> Dict`
- `set_token(token: str) -> None`
- `get_token() -> str | None`

### FunctionClient

- `invoke(function_name: str, params: Dict = None) -> Any`
- `register(name: str, code: str, runtime: str = 'nodejs') -> None`
- `get(function_name: str) -> Dict`
- `delete(function_name: str) -> None`

