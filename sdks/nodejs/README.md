# Local Cloud in a Box - Node.js SDK

Node.js SDK for Local Cloud in a Box.

## Installation

```bash
npm install @localcloud/sdk-nodejs
```

## Usage

```javascript
import { LocalCloudSDK } from '@localcloud/sdk-nodejs';

// Initialize SDK
const sdk = new LocalCloudSDK({
  baseUrl: 'http://localhost:3001/api',
  apiKey: 'your-api-key',
  tenant: 'default'
});

// Authenticate
await sdk.auth.login({
  username: 'user',
  password: 'pass'
});

// Storage operations
await sdk.storage.set('my-key', { value: 'data' });
const value = await sdk.storage.get('my-key');
await sdk.storage.delete('my-key');

// Queue operations
await sdk.queue.enqueue('my-queue', { message: 'hello' });
const message = await sdk.queue.dequeue('my-queue');

// Event bus operations
await sdk.eventBus.publish('my-topic', 'event-name', { data: 'value' });
const events = await sdk.eventBus.subscribe('my-topic');

// Function invocation
const result = await sdk.functions.invoke('my-function', { param: 'value' });
```

## API Reference

### StorageClient

- `get(key: string): Promise<any>`
- `set(key: string, value: any): Promise<void>`
- `delete(key: string): Promise<void>`
- `list(prefix?: string): Promise<string[]>`
- `has(key: string): Promise<boolean>`

### QueueClient

- `enqueue(queueName: string, message: any, priority?: number): Promise<any>`
- `dequeue(queueName: string): Promise<any>`
- `peek(queueName: string): Promise<any>`
- `size(queueName: string): Promise<number>`

### EventBusClient

- `publish(topic: string, event: string, data?: any): Promise<any>`
- `subscribe(topic: string, since?: string): Promise<any[]>`
- `history(topic: string, limit?: number): Promise<any[]>`

### AuthClient

- `login(credentials: LoginCredentials): Promise<AuthToken>`
- `logout(): Promise<void>`
- `me(): Promise<any>`
- `setToken(token: string): void`
- `getToken(): string | null`

### FunctionClient

- `invoke(functionName: string, params?: any): Promise<any>`
- `register(name: string, code: string, runtime?: string): Promise<void>`
- `get(functionName: string): Promise<any>`
- `delete(functionName: string): Promise<void>`

