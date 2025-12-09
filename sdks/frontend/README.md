# Local Cloud in a Box - Frontend Widget SDK

React Widget SDK for Local Cloud in a Box plugins.

## Installation

```bash
npm install @localcloud/sdk-widget
```

## Usage

```tsx
import React from 'react';
import { useStorage, useQueue, useEventBus, useFunction, createWidget } from '@localcloud/sdk-widget';

// Storage Widget
function StorageWidget() {
  const { value, set, isLoading } = useStorage('my-key');
  
  return (
    <div>
      <p>Value: {value}</p>
      <button onClick={() => set('new-value')}>Update</button>
    </div>
  );
}

// Queue Widget
function QueueWidget() {
  const { size, enqueue, dequeue } = useQueue('my-queue');
  
  return (
    <div>
      <p>Queue size: {size}</p>
      <button onClick={() => enqueue({ message: 'hello' })}>Enqueue</button>
      <button onClick={() => dequeue()}>Dequeue</button>
    </div>
  );
}

// Event Bus Widget
function EventBusWidget() {
  const { events, publish } = useEventBus('my-topic');
  
  return (
    <div>
      <p>Events: {events.length}</p>
      <button onClick={() => publish({ event: 'test', data: {} })}>Publish</button>
    </div>
  );
}

// Function Widget
function FunctionWidget() {
  const { invoke, result, isLoading } = useFunction('my-function');
  
  return (
    <div>
      <button onClick={() => invoke({ param: 'value' })}>Invoke</button>
      {isLoading && <p>Loading...</p>}
      {result && <p>Result: {JSON.stringify(result)}</p>}
    </div>
  );
}

// Export as widget
export default createWidget(StorageWidget);
```

## API Reference

### Hooks

- `useStorage(key: string, config?: WidgetConfig)` - Storage operations
- `useQueue(queueName: string, config?: WidgetConfig)` - Queue operations
- `useEventBus(topic: string, config?: WidgetConfig)` - Event bus operations
- `useFunction(functionName: string, config?: WidgetConfig)` - Function invocation

### Utilities

- `createWidget<P>(Component: React.ComponentType<P>)` - Create a widget component
- `createAPIClient(config?: WidgetConfig)` - Create API client instance

