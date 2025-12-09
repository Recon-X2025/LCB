# Node.js SDK Example

Quick start example using the Cloud in a Box Node.js SDK.

## Installation

```bash
npm install @localcloud/sdk-nodejs
# Or
cd ../../sdks/nodejs && npm link
npm link @localcloud/sdk-nodejs
```

## Basic Usage

```javascript
import { LocalCloud } from '@localcloud/sdk-nodejs';

const client = new LocalCloud({
  apiUrl: 'http://localhost:3001/api',
  apiKey: process.env.LOCALCLOUD_API_KEY
});

// KV Store operations
const kv = client.kvStore();
await kv.set('my-key', { data: 'value' });
const value = await kv.get('my-key');

// File storage
const files = client.files();
const fileId = await files.upload('path/to/file.txt');
const file = await files.download(fileId);

// Function execution
const functions = client.functions();
const result = await functions.invoke('my-function', { input: 'data' });

// Queue operations
const queue = client.queue();
await queue.push('my-queue', { message: 'data' });
const message = await queue.pop('my-queue');
```

## Example: Complete Application

See `example.js` for a complete example application.

## Running the Example

```bash
# Set API key
export LOCALCLOUD_API_KEY=your-api-key

# Run example
node example.js
```

