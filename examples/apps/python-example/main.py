"""
Example Python App using Local Cloud SDK
"""

import os
from localcloud import LocalCloudSDK

def main():
    # Initialize SDK
    sdk = LocalCloudSDK(
        base_url=os.getenv('LOCALCLOUD_URL', 'http://localhost:3001/api'),
        tenant='default'
    )

    try:
        # Authenticate
        print('Logging in...')
        sdk.auth.login(
            username=os.getenv('LOCALCLOUD_USER', 'admin'),
            password=os.getenv('LOCALCLOUD_PASS', 'admin')
        )
        print('✓ Logged in')

        # Storage operations
        print('\n--- Storage Operations ---')
        sdk.storage.set('sdk:test:key1', {'message': 'Hello from Python SDK!'})
        value = sdk.storage.get('sdk:test:key1')
        print(f'Got value: {value}')

        keys = sdk.storage.list('sdk:test:')
        print(f'Keys: {keys}')

        # Queue operations
        print('\n--- Queue Operations ---')
        sdk.queue.enqueue('sdk-test-queue', {'message': 'Test message'})
        queue_size = sdk.queue.size('sdk-test-queue')
        print(f'Queue size: {queue_size}')

        message = sdk.queue.dequeue('sdk-test-queue')
        print(f'Dequeued message: {message}')

        # Event bus operations
        print('\n--- Event Bus Operations ---')
        sdk.event_bus.publish('sdk-test-topic', 'test-event', {'data': 'test'})
        print('✓ Event published')

        # Function invocation
        print('\n--- Function Operations ---')
        try:
            result = sdk.functions.invoke('test-function', {'param': 'value'})
            print(f'Function result: {result}')
        except Exception as e:
            print(f'Function not found (expected): {e}')

        print('\n✓ All operations completed successfully!')
    except Exception as e:
        print(f'Error: {e}')
        exit(1)

if __name__ == '__main__':
    main()

