/**
 * Example Node.js App using Local Cloud SDK
 */

import { LocalCloudSDK } from '@localcloud/sdk-nodejs';

async function main() {
  // Initialize SDK
  const sdk = new LocalCloudSDK({
    baseUrl: process.env.LOCALCLOUD_URL || 'http://localhost:3001/api',
    tenant: 'default'
  });

  try {
    // Authenticate
    console.log('Logging in...');
    await sdk.auth.login({
      username: process.env.LOCALCLOUD_USER || 'admin',
      password: process.env.LOCALCLOUD_PASS || 'admin'
    });
    console.log('✓ Logged in');

    // Storage operations
    console.log('\n--- Storage Operations ---');
    await sdk.storage.set('sdk:test:key1', { message: 'Hello from SDK!' });
    const value = await sdk.storage.get('sdk:test:key1');
    console.log('Got value:', value);

    const keys = await sdk.storage.list('sdk:test:');
    console.log('Keys:', keys);

    // Queue operations
    console.log('\n--- Queue Operations ---');
    await sdk.queue.enqueue('sdk-test-queue', { message: 'Test message' });
    const queueSize = await sdk.queue.size('sdk-test-queue');
    console.log('Queue size:', queueSize);

    const message = await sdk.queue.dequeue('sdk-test-queue');
    console.log('Dequeued message:', message);

    // Event bus operations
    console.log('\n--- Event Bus Operations ---');
    await sdk.eventBus.publish('sdk-test-topic', 'test-event', { data: 'test' });
    console.log('✓ Event published');

    // Function invocation
    console.log('\n--- Function Operations ---');
    try {
      const result = await sdk.functions.invoke('test-function', { param: 'value' });
      console.log('Function result:', result);
    } catch (err) {
      console.log('Function not found (expected):', err.message);
    }

    console.log('\n✓ All operations completed successfully!');
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

main();

