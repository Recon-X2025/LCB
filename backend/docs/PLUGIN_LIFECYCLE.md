# Plugin Lifecycle Documentation

## Overview

Plugins in Local Cloud in a Box follow a well-defined lifecycle with hooks for different stages. This document describes the plugin lifecycle and how to implement lifecycle hooks.

## Lifecycle Stages

### 1. Install

**When:** Plugin package is installed via `localcloud pkg install <path>`

**Hook:** `onInstall(context)`

**Context:**
```javascript
{
  pluginId: string,
  pluginPath: string,
  config: object,
  storage: StorageManager,
  logger: Logger
}
```

**Purpose:**
- Create initial data structures
- Register default configuration
- Set up required resources

**Example:**
```javascript
export async function onInstall(context) {
  const { storage, pluginId } = context;
  
  // Create initial data
  await storage.put(`plugin:${pluginId}:config`, {
    enabled: false,
    settings: {}
  });
  
  console.log(`Plugin ${pluginId} installed`);
}
```

### 2. Enable

**When:** Plugin is enabled via UI or CLI

**Hook:** `onEnable(context)`

**Context:**
```javascript
{
  pluginId: string,
  config: object,
  serviceRegistry: ServiceRegistry,
  storage: StorageManager,
  logger: Logger
}
```

**Purpose:**
- Start plugin services
- Register routes/endpoints
- Initialize connections
- Start background tasks

**Example:**
```javascript
export async function onEnable(context) {
  const { serviceRegistry, pluginId } = context;
  
  // Register service
  await serviceRegistry.register({
    id: `${pluginId}-service`,
    name: 'My Plugin Service',
    start: async () => {
      console.log('Plugin service started');
    },
    stop: async () => {
      console.log('Plugin service stopped');
    }
  });
  
  console.log(`Plugin ${pluginId} enabled`);
}
```

### 3. Disable

**When:** Plugin is disabled via UI or CLI

**Hook:** `onDisable(context)`

**Context:**
```javascript
{
  pluginId: string,
  config: object,
  serviceRegistry: ServiceRegistry,
  storage: StorageManager,
  logger: Logger
}
```

**Purpose:**
- Stop plugin services
- Clean up resources
- Unregister routes/endpoints
- Stop background tasks

**Example:**
```javascript
export async function onDisable(context) {
  const { serviceRegistry, pluginId } = context;
  
  // Stop service
  await serviceRegistry.stop(`${pluginId}-service`);
  
  console.log(`Plugin ${pluginId} disabled`);
}
```

### 4. Uninstall

**When:** Plugin package is removed via `localcloud pkg remove <name>`

**Hook:** `onUninstall(context)`

**Context:**
```javascript
{
  pluginId: string,
  pluginPath: string,
  storage: StorageManager,
  logger: Logger
}
```

**Purpose:**
- Clean up all plugin data
- Remove configuration
- Delete resources
- Unregister everything

**Example:**
```javascript
export async function onUninstall(context) {
  const { storage, pluginId } = context;
  
  // Delete all plugin data
  const keys = await storage.list(`plugin:${pluginId}:`);
  for (const key of keys) {
    await storage.delete(key);
  }
  
  console.log(`Plugin ${pluginId} uninstalled`);
}
```

### 5. Upgrade

**When:** Plugin package is updated to a new version

**Hook:** `onUpgrade(context)`

**Context:**
```javascript
{
  pluginId: string,
  oldVersion: string,
  newVersion: string,
  config: object,
  storage: StorageManager,
  logger: Logger
}
```

**Purpose:**
- Migrate data structures
- Update configuration
- Handle breaking changes
- Preserve user data

**Example:**
```javascript
export async function onUpgrade(context) {
  const { storage, pluginId, oldVersion, newVersion } = context;
  
  // Migrate from v1 to v2
  if (oldVersion === '1.0.0' && newVersion === '2.0.0') {
    const oldConfig = await storage.get(`plugin:${pluginId}:config`);
    
    // Migrate config
    const newConfig = {
      ...oldConfig,
      version: '2.0.0',
      newField: 'default-value'
    };
    
    await storage.put(`plugin:${pluginId}:config`, newConfig);
  }
  
  console.log(`Plugin ${pluginId} upgraded from ${oldVersion} to ${newVersion}`);
}
```

## Plugin Structure

### Node.js Plugin

```
my-plugin/
├── package.json
├── index.js
├── lib/
│   └── service.js
└── README.md
```

**package.json:**
```json
{
  "name": "my-plugin",
  "version": "1.0.0",
  "localcloud": {
    "plugin": true,
    "id": "my-plugin",
    "hooks": {
      "onInstall": "./index.js",
      "onEnable": "./index.js",
      "onDisable": "./index.js",
      "onUninstall": "./index.js",
      "onUpgrade": "./index.js"
    }
  }
}
```

**index.js:**
```javascript
export async function onInstall(context) {
  // Install logic
}

export async function onEnable(context) {
  // Enable logic
}

export async function onDisable(context) {
  // Disable logic
}

export async function onUninstall(context) {
  // Uninstall logic
}

export async function onUpgrade(context) {
  // Upgrade logic
}
```

### Python Plugin

```
my-plugin/
├── setup.py
├── my_plugin/
│   ├── __init__.py
│   └── plugin.py
└── README.md
```

**setup.py:**
```python
setup(
    name="my-plugin",
    version="1.0.0",
    entry_points={
        'localcloud.plugin': [
            'my-plugin = my_plugin.plugin:Plugin'
        ]
    }
)
```

**plugin.py:**
```python
class Plugin:
    async def on_install(self, context):
        # Install logic
        pass
    
    async def on_enable(self, context):
        # Enable logic
        pass
    
    async def on_disable(self, context):
        # Disable logic
        pass
    
    async def on_uninstall(self, context):
        # Uninstall logic
        pass
    
    async def on_upgrade(self, context):
        # Upgrade logic
        pass
```

### Frontend Widget Plugin

```
my-widget/
├── package.json
├── src/
│   └── Widget.tsx
└── README.md
```

**package.json:**
```json
{
  "name": "my-widget",
  "version": "1.0.0",
  "localcloud": {
    "widget": true,
    "id": "my-widget",
    "component": "./src/Widget.tsx"
  }
}
```

**Widget.tsx:**
```tsx
import React from 'react';
import { useStorage, createWidget } from '@localcloud/sdk-widget';

function MyWidget() {
  const { value } = useStorage('my-key');
  
  return <div>Value: {value}</div>;
}

export default createWidget(MyWidget);
```

## Lifecycle Flow

```
Install → Enable → (Running) → Disable → Uninstall
                ↑              ↓
                └──────────────┘
                
Upgrade can occur at any time:
  Install → Enable → Upgrade → (Running) → Disable → Uninstall
```

## Best Practices

1. **Idempotency**: Lifecycle hooks should be idempotent (safe to call multiple times)
2. **Error Handling**: Always handle errors gracefully
3. **Cleanup**: Always clean up resources in disable/uninstall hooks
4. **Migration**: Use upgrade hook for data migrations
5. **Logging**: Use provided logger for all operations
6. **Configuration**: Store configuration in storage with plugin prefix
7. **Services**: Register services in enable, unregister in disable
8. **Resources**: Create resources in install/enable, delete in disable/uninstall

## Example Plugin Repositories

See:
- `examples/plugins/nodejs-example/` - Node.js plugin example
- `examples/plugins/python-example/` - Python plugin example
- `examples/plugins/widget-example/` - Frontend widget example

