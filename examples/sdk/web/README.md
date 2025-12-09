# Web SDK Example

Quick start example using the Cloud in a Box Web SDK (React/JavaScript).

## Installation

```bash
npm install @localcloud/sdk-frontend
```

## Basic Usage

```javascript
import { LocalCloud } from '@localcloud/sdk-frontend';

const client = new LocalCloud({
  apiUrl: 'http://localhost:3001/api',
  apiKey: 'your-api-key'
});

// KV Store operations
const kv = client.kvStore();
await kv.set('my-key', { data: 'value' });
const value = await kv.get('my-key');

// File upload
const files = client.files();
const fileId = await files.upload(file);
const fileUrl = await files.getUrl(fileId);
```

## React Example

See `App.jsx` for a complete React example.

## Running the Example

```bash
npm install
npm start
```

