# Plugin Manifest Specification
## Local Cloud in a Box

**Version:** 1.0  
**Date:** 2024

---

## Overview

The plugin manifest (`manifest.json`) is the core configuration file for every Local Cloud in a Box plugin. It defines the plugin's identity, capabilities, permissions, and integration points.

---

## Schema

### Root Properties

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `id` | string | Yes | Unique plugin identifier (reverse DNS format) |
| `name` | string | Yes | Human-readable plugin name |
| `version` | string | Yes | Semantic version (major.minor.patch) |
| `description` | string | Yes | Plugin description (max 500 chars) |
| `author` | object | Yes | Author information |
| `license` | string | Yes | License identifier (MIT, Apache-2.0, etc.) |
| `homepage` | string | No | Plugin homepage URL |
| `repository` | string | No | Source code repository URL |
| `keywords` | string[] | No | Search keywords |
| `categories` | string[] | Yes | Plugin categories |
| `icon` | string | No | Icon file path (relative) |
| `screenshots` | string[] | No | Screenshot file paths |
| `entryPoints` | object | Yes | Plugin entry points |
| `permissions` | object | Yes | Required permissions |
| `uiWidgets` | object[] | No | UI widget definitions |
| `httpRoutes` | object[] | No | HTTP route definitions |
| `cronJobs` | object[] | No | Cron job definitions |
| `kvNamespaces` | object[] | No | KV namespace definitions |
| `dependencies` | object | No | NPM dependencies |
| `peerDependencies` | object | No | Peer dependencies |
| `minVersion` | string | No | Minimum LCB version required |
| `maxVersion` | string | No | Maximum LCB version supported |
| `pricing` | object | Yes | Pricing information |
| `metadata` | object | No | Marketplace metadata |

---

## Property Details

### `id` (string, required)

Unique plugin identifier in reverse DNS format.

**Format:** `com.example.myplugin`

**Rules:**
- Must start with a letter
- Can contain letters, numbers, dots, hyphens
- Must be globally unique
- Recommended: Use your domain name

**Examples:**
- `com.localcloud.analytics`
- `io.github.username.plugin`
- `org.example.storage-plugin`

---

### `version` (string, required)

Semantic version number.

**Format:** `major.minor.patch` (e.g., `1.0.0`)

**Rules:**
- Must follow semantic versioning
- Must be incremented for each release
- Cannot be downgraded

---

### `author` (object, required)

```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "url": "https://example.com"
}
```

**Properties:**
- `name` (string, required): Author name
- `email` (string, required): Contact email
- `url` (string, optional): Author website

---

### `entryPoints` (object, required)

Defines plugin code entry points.

```json
{
  "main": "./lib/index.js",
  "install": "./lib/install.js",
  "uninstall": "./lib/uninstall.js",
  "upgrade": "./lib/upgrade.js"
}
```

**Properties:**
- `main` (string, required): Main plugin entry point
- `install` (string, optional): Installation hook
- `uninstall` (string, optional): Uninstallation hook
- `upgrade` (string, optional): Upgrade hook

**Hook Signatures:**
```javascript
// install.js
export async function install(context) {
  // context: { kv, queue, storage, logger }
  // Setup plugin resources
}

// uninstall.js
export async function uninstall(context) {
  // Cleanup plugin resources
}

// upgrade.js
export async function upgrade(oldVersion, newVersion, context) {
  // Migrate data from oldVersion to newVersion
}
```

---

### `permissions` (object, required)

Declares required permissions. All permissions must be explicitly declared.

```json
{
  "kv": ["namespace1", "namespace2"],
  "queue": ["queue1"],
  "storage": ["bucket1"],
  "functions": ["invoke"],
  "http": ["routes"],
  "events": ["publish", "subscribe"],
  "secrets": ["read:secret1", "read:secret2"]
}
```

**Permission Types:**
- `kv`: Array of KV namespace names
- `queue`: Array of queue names
- `storage`: Array of storage bucket names
- `functions`: `["invoke"]` to allow function invocation
- `http`: `["routes"]` to allow HTTP route registration
- `events`: `["publish"]` and/or `["subscribe"]` for event bus
- `secrets`: Array of secret names with access type (`read:`, `write:`)

**Security:**
- No default permissions
- Runtime enforces declared permissions
- Access to undeclared resources throws error

---

### `uiWidgets` (array, optional)

Defines React UI components to inject into the dashboard.

```json
[
  {
    "id": "dashboard-widget",
    "name": "Dashboard Widget",
    "component": "./widgets/DashboardWidget.jsx",
    "route": "/dashboard/widget",
    "icon": "dashboard",
    "position": "dashboard"
  }
]
```

**Properties:**
- `id` (string, required): Unique widget ID
- `name` (string, required): Widget display name
- `component` (string, required): React component file path
- `route` (string, optional): Widget route path
- `icon` (string, optional): Icon name
- `position` (string, optional): `dashboard`, `sidebar`, `header`

---

### `httpRoutes` (array, optional)

Defines HTTP API routes.

```json
[
  {
    "path": "/api/plugin/myplugin",
    "method": "GET",
    "handler": "./routes/api.js",
    "auth": true
  }
]
```

**Properties:**
- `path` (string, required): Route path (must start with `/api/plugin/<plugin-id>`)
- `method` (string, required): HTTP method (GET, POST, PUT, DELETE)
- `handler` (string, required): Handler function file path
- `auth` (boolean, optional): Require authentication (default: true)

**Handler Signature:**
```javascript
export async function handler(request, reply) {
  // request: Fastify request object
  // reply: Fastify reply object
  return { data: 'response' };
}
```

---

### `cronJobs` (array, optional)

Defines scheduled tasks.

```json
[
  {
    "id": "daily-cleanup",
    "schedule": "0 0 * * *",
    "handler": "./jobs/cleanup.js",
    "timezone": "UTC"
  }
]
```

**Properties:**
- `id` (string, required): Unique job ID
- `schedule` (string, required): Cron expression
- `handler` (string, required): Handler function file path
- `timezone` (string, optional): Timezone (default: UTC)

**Handler Signature:**
```javascript
export async function handler(context) {
  // context: { kv, queue, storage, logger }
  // Scheduled task logic
}
```

---

### `kvNamespaces` (array, optional)

Declares KV namespaces used by the plugin.

```json
[
  {
    "name": "plugin-data",
    "description": "Plugin data storage"
  }
]
```

**Properties:**
- `name` (string, required): Namespace name
- `description` (string, optional): Namespace description

---

### `pricing` (object, required)

Defines plugin pricing model.

```json
{
  "type": "free" | "paid" | "subscription",
  "price": 9.99,
  "currency": "USD",
  "trialDays": 7
}
```

**Properties:**
- `type` (string, required): Pricing type
  - `free`: No payment required
  - `paid`: One-time payment
  - `subscription`: Recurring payment
- `price` (number, required for paid): Price amount
- `currency` (string, required for paid): Currency code (USD, EUR, etc.)
- `trialDays` (number, optional): Free trial days

---

### `dependencies` (object, optional)

NPM dependencies required by the plugin.

```json
{
  "lodash": "^4.17.21",
  "axios": "^1.0.0"
}
```

**Rules:**
- Must be valid NPM package names
- Version ranges supported
- Installed in plugin sandbox

---

## Example Manifest

```json
{
  "id": "com.example.analytics",
  "name": "Analytics Plugin",
  "version": "1.0.0",
  "description": "Advanced analytics and reporting",
  "author": {
    "name": "Example Corp",
    "email": "support@example.com",
    "url": "https://example.com"
  },
  "license": "MIT",
  "homepage": "https://example.com/analytics",
  "repository": "https://github.com/example/analytics-plugin",
  "keywords": ["analytics", "reporting", "metrics"],
  "categories": ["analytics"],
  "icon": "icon.png",
  "screenshots": ["screenshot1.png", "screenshot2.png"],
  "entryPoints": {
    "main": "./lib/index.js",
    "install": "./lib/install.js",
    "uninstall": "./lib/uninstall.js"
  },
  "permissions": {
    "kv": ["analytics-data"],
    "queue": ["analytics-queue"],
    "http": ["routes"],
    "events": ["subscribe"]
  },
  "uiWidgets": [
    {
      "id": "analytics-dashboard",
      "name": "Analytics Dashboard",
      "component": "./widgets/Dashboard.jsx",
      "route": "/analytics/dashboard"
    }
  ],
  "httpRoutes": [
    {
      "path": "/api/plugin/analytics/report",
      "method": "GET",
      "handler": "./routes/report.js"
    }
  ],
  "cronJobs": [
    {
      "id": "daily-report",
      "schedule": "0 0 * * *",
      "handler": "./jobs/daily-report.js"
    }
  ],
  "kvNamespaces": [
    {
      "name": "analytics-data",
      "description": "Analytics data storage"
    }
  ],
  "dependencies": {
    "chart.js": "^4.0.0"
  },
  "minVersion": "1.0.0",
  "pricing": {
    "type": "paid",
    "price": 19.99,
    "currency": "USD",
    "trialDays": 14
  }
}
```

---

## Validation Rules

1. **Required Fields:** All required fields must be present
2. **Format Validation:** IDs, versions, URLs must match formats
3. **File Existence:** All referenced files must exist in package
4. **Permission Declaration:** All used APIs must be declared
5. **Version Compatibility:** minVersion/maxVersion must be valid
6. **Dependency Resolution:** All dependencies must be resolvable

---

## Versioning

- **Major (1.0.0):** Breaking changes
- **Minor (0.1.0):** New features, backward compatible
- **Patch (0.0.1):** Bug fixes, backward compatible

---

**Document Owner:** Platform Engineering  
**Last Updated:** 2024

