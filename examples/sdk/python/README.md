# Python SDK Example

Quick start example using the Cloud in a Box Python SDK.

## Installation

```bash
pip install localcloud-sdk-python
# Or
cd ../../sdks/python && pip install -e .
```

## Basic Usage

```python
from localcloud import LocalCloud

client = LocalCloud(
    api_url='http://localhost:3001/api',
    api_key=os.getenv('LOCALCLOUD_API_KEY')
)

# KV Store operations
kv = client.kv_store()
kv.set('my-key', {'data': 'value'})
value = kv.get('my-key')

# File storage
files = client.files()
file_id = files.upload('path/to/file.txt')
file_content = files.download(file_id)

# Function execution
functions = client.functions()
result = functions.invoke('my-function', {'input': 'data'})

# Queue operations
queue = client.queue()
queue.push('my-queue', {'message': 'data'})
message = queue.pop('my-queue')
```

## Example: Complete Application

See `example.py` for a complete example application.

## Running the Example

```bash
# Set API key
export LOCALCLOUD_API_KEY=your-api-key

# Run example
python example.py
```

