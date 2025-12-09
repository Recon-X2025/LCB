# Plugin Marketplace Architecture
## Local Cloud in a Box

**Version:** 1.0  
**Date:** 2024  
**Status:** Architecture Design Document

---

## Executive Summary

The Plugin Marketplace enables third-party developers to extend Local Cloud in a Box with custom functionality. Plugins are signed, sandboxed, and distributed through a secure marketplace with support for both free and paid plugins. The architecture ensures security, isolation, and a smooth developer experience.

---

## 1. System Overview

### 1.1 Components

```
┌─────────────────────────────────────────────────────────────┐
│                    Plugin Marketplace                        │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │   Developer  │  │  Marketplace │  │   Runtime    │     │
│  │    Portal    │  │    Server     │  │   Engine    │     │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘     │
│         │                 │                  │              │
│         │                 │                  │              │
│  ┌──────▼─────────────────▼──────────────────▼───────┐     │
│  │         Plugin Package (.lcpkg)                  │     │
│  │  ┌──────────────┐  ┌──────────────┐              │     │
│  │  │  manifest    │  │   Code +     │              │     │
│  │  │  .json       │  │   Signature  │              │     │
│  │  └──────────────┘  └──────────────┘              │     │
│  └───────────────────────────────────────────────────┘     │
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │   Signing   │  │   Vetting    │  │   Billing    │     │
│  │    Tool     │  │   Pipeline   │  │   System    │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
```

### 1.2 Data Flow

1. **Developer** creates plugin → signs with CLI → uploads to marketplace
2. **Marketplace** validates → runs vetting pipeline → publishes
3. **User** browses marketplace → purchases (if paid) → installs plugin
4. **Runtime** loads plugin → validates signature → enforces permissions → executes

---

## 2. Plugin Manifest Specification

### 2.1 Manifest Schema (manifest.json)

```json
{
  "id": "com.example.myplugin",
  "name": "My Awesome Plugin",
  "version": "1.0.0",
  "description": "Does awesome things",
  "author": {
    "name": "John Doe",
    "email": "john@example.com",
    "url": "https://example.com"
  },
  "license": "MIT",
  "homepage": "https://example.com/plugin",
  "repository": "https://github.com/example/myplugin",
  "keywords": ["storage", "analytics"],
  "categories": ["storage", "analytics"],
  "icon": "icon.png",
  "screenshots": ["screenshot1.png"],
  "entryPoints": {
    "main": "./lib/index.js",
    "install": "./lib/install.js",
    "uninstall": "./lib/uninstall.js",
    "upgrade": "./lib/upgrade.js"
  },
  "permissions": {
    "kv": ["namespace1", "namespace2"],
    "queue": ["queue1"],
    "storage": ["bucket1"],
    "functions": ["invoke"],
    "http": ["routes"],
    "events": ["publish", "subscribe"],
    "secrets": ["read:secret1"]
  },
  "uiWidgets": [
    {
      "id": "dashboard-widget",
      "name": "Dashboard Widget",
      "component": "./widgets/DashboardWidget.jsx",
      "route": "/dashboard/widget"
    }
  ],
  "httpRoutes": [
    {
      "path": "/api/plugin/myplugin",
      "method": "GET",
      "handler": "./routes/api.js"
    }
  ],
  "cronJobs": [
    {
      "id": "daily-cleanup",
      "schedule": "0 0 * * *",
      "handler": "./jobs/cleanup.js"
    }
  ],
  "kvNamespaces": [
    {
      "name": "plugin-data",
      "description": "Plugin data storage"
    }
  ],
  "dependencies": {
    "lodash": "^4.17.21"
  },
  "peerDependencies": {
    "react": "^18.0.0"
  },
  "minVersion": "1.0.0",
  "maxVersion": "2.0.0",
  "pricing": {
    "type": "free" | "paid" | "subscription",
    "price": 9.99,
    "currency": "USD",
    "trialDays": 7
  },
  "metadata": {
    "createdAt": "2024-01-15T00:00:00Z",
    "updatedAt": "2024-01-15T00:00:00Z",
    "downloads": 1234,
    "rating": 4.5,
    "reviews": 42
  }
}
```

### 2.2 Manifest Validation Rules

- `id`: Must be reverse DNS format (com.example.plugin)
- `version`: Semantic versioning (major.minor.patch)
- `entryPoints.main`: Required, must exist
- `permissions`: Must be explicitly declared
- `pricing`: Required for paid plugins
- All file paths must be relative to plugin root

---

## 3. Plugin Package Format (.lcpkg)

### 3.1 Package Structure

```
myplugin-1.0.0.lcpkg (ZIP archive)
├── manifest.json          # Plugin manifest
├── signature.sig          # RSA signature of manifest + files
├── lib/                   # Plugin code
│   ├── index.js
│   ├── install.js
│   └── ...
├── widgets/               # UI components (optional)
│   └── DashboardWidget.jsx
├── routes/                # HTTP routes (optional)
│   └── api.js
├── jobs/                  # Cron jobs (optional)
│   └── cleanup.js
├── assets/                # Static assets
│   ├── icon.png
│   └── screenshots/
└── package.json           # NPM dependencies (optional)
```

### 3.2 Signature Format

The signature is a base64-encoded RSA-SHA256 signature of:
1. Manifest JSON (canonicalized)
2. All file checksums (SHA256) in sorted order

```json
{
  "algorithm": "RSA-SHA256",
  "signature": "base64-encoded-signature",
  "timestamp": "2024-01-15T00:00:00Z",
  "signer": "marketplace.localcloud.io",
  "certificate": "base64-encoded-certificate"
}
```

### 3.3 Package Validation

1. Verify ZIP structure
2. Extract and validate manifest.json
3. Verify signature against marketplace public key
4. Validate file checksums
5. Check permissions and dependencies

---

## 4. Plugin Sandbox Loader

### 4.1 Installation Process

```javascript
async function installPlugin(packagePath) {
  // 1. Extract package
  const extracted = await extractPackage(packagePath);
  
  // 2. Validate manifest
  const manifest = await validateManifest(extracted.manifest);
  
  // 3. Verify signature
  await verifySignature(extracted.signature, manifest);
  
  // 4. Check permissions
  await checkPermissions(manifest.permissions);
  
  // 5. Install to /plugins/<id>
  const pluginDir = `/plugins/${manifest.id}`;
  await installFiles(extracted, pluginDir);
  
  // 6. Install dependencies
  await installDependencies(pluginDir, manifest.dependencies);
  
  // 7. Run install hook
  if (manifest.entryPoints.install) {
    await runInstallHook(pluginDir, manifest);
  }
  
  // 8. Register plugin
  await registerPlugin(manifest);
}
```

### 4.2 Runtime Loading

```javascript
class PluginLoader {
  async loadPlugin(pluginId) {
    const manifest = await loadManifest(pluginId);
    const sandbox = this.createSandbox(manifest);
    
    // Load main entry point
    const plugin = await sandbox.load(manifest.entryPoints.main);
    
    // Register UI widgets
    for (const widget of manifest.uiWidgets || []) {
      await this.registerWidget(widget);
    }
    
    // Register HTTP routes
    for (const route of manifest.httpRoutes || []) {
      await this.registerRoute(route);
    }
    
    // Register cron jobs
    for (const job of manifest.cronJobs || []) {
      await this.registerCronJob(job);
    }
    
    return plugin;
  }
  
  createSandbox(manifest) {
    return new VM2Sandbox({
      permissions: manifest.permissions,
      allowedModules: manifest.dependencies,
      timeout: 5000
    });
  }
}
```

---

## 5. Plugin Signing System

### 5.1 Signing CLI Tool

```bash
# Generate developer key pair
localcloud plugin sign generate-key --out developer.key

# Sign plugin package
localcloud plugin sign sign \
  --package ./myplugin \
  --key developer.key \
  --out myplugin-1.0.0.lcpkg

# Verify signature
localcloud plugin sign verify \
  --package myplugin-1.0.0.lcpkg \
  --cert marketplace.crt
```

### 5.2 Signing Process

1. Developer creates plugin package
2. Marketplace validates plugin
3. Marketplace signs with marketplace private key
4. Package includes marketplace signature
5. Runtime verifies against marketplace public key

---

## 6. Marketplace Server

### 6.1 API Endpoints

**Public APIs:**
- `GET /api/marketplace/plugins` - List plugins
- `GET /api/marketplace/plugins/:id` - Get plugin details
- `GET /api/marketplace/plugins/:id/download` - Download plugin
- `POST /api/marketplace/plugins/:id/purchase` - Purchase plugin
- `GET /api/marketplace/categories` - List categories

**Developer APIs:**
- `POST /api/marketplace/developers/register` - Register developer
- `POST /api/marketplace/developers/plugins` - Upload plugin
- `PUT /api/marketplace/developers/plugins/:id` - Update plugin
- `GET /api/marketplace/developers/plugins` - List developer plugins
- `GET /api/marketplace/developers/analytics` - View sales analytics

**Admin APIs:**
- `POST /api/marketplace/admin/vet` - Submit for review
- `POST /api/marketplace/admin/approve` - Approve plugin
- `POST /api/marketplace/admin/reject` - Reject plugin

### 6.2 Payment Flow

1. User selects paid plugin
2. Redirect to Stripe Checkout (or offline license)
3. Payment processed
4. License generated and stored
5. User downloads plugin with license
6. Runtime validates license on install

---

## 7. Vetting & Review Pipeline

### 7.1 Automated Checks

1. **Static Analysis:**
   - ESLint/security linters
   - Dependency vulnerability scan
   - Malware detection
   - Code quality metrics

2. **Manifest Validation:**
   - Schema validation
   - Permission checks
   - Dependency resolution
   - Version compatibility

3. **Runtime Smoke Tests:**
   - Install/uninstall test
   - Basic functionality test
   - Permission boundary test
   - Resource cleanup test

### 7.2 Manual Review

- Code review for security issues
- Functionality verification
- UI/UX review
- Documentation check

### 7.3 Review Queue

```
New Plugin → Automated Checks → Pass? → Manual Review → Approved/Rejected
                              ↓ Fail
                           Reject with feedback
```

---

## 8. Plugin Runtime Isolation

### 8.1 VM2 Sandbox

```javascript
const { VM } = require('vm2');

class PluginSandbox {
  constructor(manifest) {
    this.vm = new VM({
      timeout: 5000,
      sandbox: this.createSandbox(manifest),
      require: {
        external: manifest.dependencies || [],
        builtin: ['fs', 'path'], // Restricted
        root: './plugins'
      }
    });
  }
  
  createSandbox(manifest) {
    return {
      // Allowed APIs based on permissions
      kv: manifest.permissions.kv ? this.createKVProxy(manifest.permissions.kv) : null,
      queue: manifest.permissions.queue ? this.createQueueProxy(manifest.permissions.queue) : null,
      storage: manifest.permissions.storage ? this.createStorageProxy(manifest.permissions.storage) : null,
      secrets: manifest.permissions.secrets ? this.createSecretsProxy(manifest.permissions.secrets) : null,
      // Restricted
      require: this.restrictedRequire,
      process: null,
      fs: null,
      child_process: null
    };
  }
  
  createSecretsProxy(allowedSecrets) {
    return {
      get: async (secretName) => {
        if (!allowedSecrets.includes(secretName)) {
          throw new Error(`Access denied to secret: ${secretName}`);
        }
        return await secretsService.get(secretName);
      }
    };
  }
}
```

### 8.2 Permission Enforcement

- **KV Access:** Only allowed namespaces
- **Queue Access:** Only allowed queues
- **Storage Access:** Only allowed buckets
- **Secrets:** Only explicitly allowed secrets
- **Functions:** Invoke-only, no code access
- **HTTP Routes:** Scoped to plugin namespace
- **Events:** Only allowed event types

---

## 9. Plugin Update Lifecycle

### 9.1 Upgrade Process

```javascript
async function upgradePlugin(pluginId, newVersion) {
  const current = await getPlugin(pluginId);
  const newPackage = await downloadPlugin(pluginId, newVersion);
  
  // 1. Backup current version
  await backupPlugin(current);
  
  // 2. Run pre-upgrade hook
  if (current.manifest.entryPoints.upgrade) {
    await runUpgradeHook(current, newPackage, 'pre');
  }
  
  // 3. Install new version
  await installPlugin(newPackage);
  
  // 4. Run post-upgrade hook
  if (newPackage.manifest.entryPoints.upgrade) {
    await runUpgradeHook(current, newPackage, 'post');
  }
  
  // 5. Verify new version
  await verifyPlugin(pluginId);
}
```

### 9.2 Rollback Support

- Keep previous version in `/plugins/<id>/versions/`
- Rollback command: `localcloud plugin rollback <id> <version>`
- Automatic rollback on upgrade failure

---

## 10. Developer Portal

### 10.1 Features

- **Plugin Management:**
  - Upload new plugin
  - Update existing plugin
  - Set pricing
  - View analytics

- **Analytics:**
  - Downloads
  - Sales revenue
  - User ratings
  - Error reports

- **Documentation:**
  - API reference
  - SDK documentation
  - Examples
  - Best practices

---

## 11. Security Considerations

### 11.1 Code Signing
- Mandatory for all plugins
- Marketplace signs all published plugins
- Runtime verifies signature before execution

### 11.2 Permission Gating
- Explicit permission declaration
- Runtime enforcement
- No default permissions

### 11.3 Secrets Protection
- Secrets never exposed to plugins by default
- Explicit secret proxy for allowed secrets
- Audit logging for secret access

### 11.4 Sandbox Isolation
- VM2 or child process isolation
- Restricted file system access
- Network restrictions
- Resource limits (CPU, memory)

---

## 12. Billing & Licensing

### 12.1 Pricing Models

- **Free:** No payment required
- **One-time:** Single payment, lifetime license
- **Subscription:** Recurring monthly/annual payment
- **Usage-based:** Pay per API call/operation

### 12.2 License Format

```json
{
  "pluginId": "com.example.myplugin",
  "version": "1.0.0",
  "licenseType": "paid",
  "purchasedAt": "2024-01-15T00:00:00Z",
  "expiresAt": null,
  "userId": "user-123",
  "signature": "base64-signature"
}
```

### 12.3 Revenue Split

- Developer: 80%
- Marketplace: 20%
- Payment processor: ~3% (Stripe)

---

## 13. Implementation Phases

### Phase 1: Core Infrastructure (Weeks 1-4)
- Manifest specification
- Package format (.lcpkg)
- Signing CLI tool
- Basic installer

### Phase 2: Runtime & Security (Weeks 5-8)
- VM2 sandbox implementation
- Permission enforcement
- Plugin loader
- Security testing

### Phase 3: Marketplace (Weeks 9-12)
- Marketplace server
- Developer portal
- Payment integration
- Basic vetting pipeline

### Phase 4: Advanced Features (Weeks 13-16)
- Advanced vetting
- Analytics
- Update lifecycle
- Developer tools

---

## 14. Success Metrics

- **Developer Adoption:**
  - Number of registered developers
  - Plugins published
  - Plugin quality (ratings)

- **User Adoption:**
  - Plugins installed
  - Paid plugin purchases
  - User satisfaction

- **Revenue:**
  - Marketplace GMV
  - Developer payouts
  - Platform revenue (20% cut)

---

**Document Owner:** Platform Engineering  
**Review Cycle:** Monthly  
**Last Updated:** 2024

