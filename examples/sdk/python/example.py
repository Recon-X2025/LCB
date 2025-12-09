#!/usr/bin/env python3
"""
Cloud in a Box Python SDK Example
"""
import os
import sys
from localcloud import LocalCloud

API_URL = os.getenv('LOCALCLOUD_API_URL', 'http://localhost:3001/api')
API_KEY = os.getenv('LOCALCLOUD_API_KEY', '')

def main():
    print('🚀 Cloud in a Box Python SDK Example\n')
    
    client = LocalCloud(api_url=API_URL, api_key=API_KEY)
    
    try:
        # KV Store example
        print('📦 KV Store Example:')
        kv = client.kv_store()
        kv.set('example-key', {'message': 'Hello from Python SDK'})
        value = kv.get('example-key')
        print(f'  Set and retrieved: {value}')
        
        # Queue example
        print('\n📬 Queue Example:')
        queue = client.queue()
        queue.push('example-queue', {'job': 'test-job', 'data': 'example'})
        message = queue.pop('example-queue')
        print(f'  Pushed and popped: {message}')
        
        # File storage example
        print('\n📁 File Storage Example:')
        files = client.files()
        file_id = files.upload(b'Test file content', 'test.txt')
        print(f'  Uploaded file: {file_id}')
        
        print('\n✅ All examples completed successfully!')
    except Exception as e:
        print(f'❌ Error: {e}')
        sys.exit(1)

if __name__ == '__main__':
    main()

