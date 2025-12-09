# Local Cloud In A Box (LCB) - Project Specification

## Project Overview

**Local Cloud In A Box (LCB)** is a self-contained, offline-first, local cloud runtime that provides cloud-like services running entirely on your local machine. It enables users to store data, run functions, route requests, and extend functionality via plugins - all without requiring internet connectivity or external APIs.

## Core Principles

- ✅ **100% Local Execution** - No internet, no external APIs
- ✅ **Modular Architecture** - Service-based design with clear boundaries
- ✅ **Deterministic Behavior** - Predictable, reproducible results
- ✅ **Cross-Platform** - macOS, Windows, Linux support
- ✅ **Simple CLI + Web UI** - Easy to use and manage

## Technology Stack

### Backend
- **Runtime:** Node.js with ES Modules
- **Framework:** Fastify (lightweight, fast alternative to Express)
- **Sandbox:** VM2 for secure JavaScript execution
- **Storage:** 
  - Local File System for buckets/files
  - SQLite (better-sqlite3) for metadata and KV store
  - LevelDB-style abstraction via storage engines
- **Queue:** File-backed queue with priority support
- **API Gateway:** Fastify router with middleware chain
- **Authentication:** bcrypt + session cookies
- **Encryption:** AES-256-GCM with OS keychain

### Frontend
- **Framework:** React 18
- **Build Tool:** Vite
- **Styling:** Tailwind CSS
- **State Management:** Zustand
- **API Client:** React Query
- **Routing:** React Router

### CLI
- **Framework:** Node.js with commander.js-style interface
- **Commands:** Cluster join, plugin install, encrypt/decrypt

### Packaging
- **Desktop:** Electron (electron-app folder)
- **Standalone:** Node.js with pkg support

## Core Services Implementation

### 1. Storage Service ✅
**Location:** `backend/services/file-storage/`

**Features:**
- S3-like bucket operations
- File upload/download
- Metadata management
- Local file system storage
- Storage abstraction layer

**API:**
- `POST /api/file-storage/buckets` - Create bucket
- `GET /api/file-storage/buckets` - List buckets
- `POST /api/file-storage/buckets/:bucket/files` - Upload file
- `GET /api/file-storage/buckets/:bucket/files/:file` - Download file
- `DELETE /api/file-storage/buckets/:bucket/files/:file` - Delete file

### 2. Function Runtime Service ✅
**Location:** `backend/src/compute/FunctionRuntime.js`

**Features:**
- Lambda-like function execution
- Sandboxed subprocess execution
- JavaScript and Python support
- Cold start management
- Hot pool for warm functions
- Resource limits (CPU %, memory MB)
- Multiple trigger types

**API:**
- `POST /api/compute/functions` - Create function
- `GET /api/compute/functions` - List functions
- `POST /api/compute/functions/:id/execute` - Execute function
- `GET /api/compute/functions/:id` - Get function details

**Triggers:**
- HTTP endpoints
- Queue messages
- Cron schedules
- KV-watch (key changes)

### 3. API Gateway Service ✅
**Location:** `backend/src/api/routes.js`

**Features:**
- Request routing
- Authentication middleware
- Authorization (RBAC)
- Rate limiting structure
- CORS support
- Request/response logging

**Middleware Chain:**
1. CORS handling
2. Cookie parsing
3. Session management
4. Authentication check
5. Permission verification
6. Route handler

### 4. Queue Service ✅
**Location:** `backend/services/queue/`

**Features:**
- SQS-like message queue
- Priority queues
- File-backed persistence
- FIFO and priority ordering
- Message visibility timeout
- Dead letter queue support

**API:**
- `POST /api/queue/:queueName/enqueue` - Enqueue message
- `POST /api/queue/:queueName/dequeue` - Dequeue message
- `GET /api/queue/:queueName/size` - Get queue size
- `GET /api/queue/:queueName/peek` - Peek at messages

### 5. Key-Value Store Service ✅
**Location:** `backend/services/kv-store/`

**Features:**
- Redis-like key-value operations
- TTL support
- Namespace isolation
- Tenant-aware storage
- Pluggable storage engines

**API:**
- `GET /api/kv-store/:key` - Get value
- `PUT /api/kv-store/:key` - Set value
- `DELETE /api/kv-store/:key` - Delete key
- `GET /api/kv-store?prefix=...` - List keys with prefix

### 6. Identity Service ✅
**Location:** `backend/src/auth/IdentityStore.js`

**Features:**
- User management
- Role-based access control (RBAC)
- Session management
- Token-based authentication
- Tenant isolation
- Password hashing (bcrypt)

**Roles:**
- Admin - Full access
- Dev - Development tools
- Ops - Operations
- Readonly - Read-only access

**API:**
- `POST /api/auth/login` - Authenticate
- `POST /api/auth/logout` - Logout
- `GET /api/auth/me` - Current user
- `GET /api/auth/users` - List users
- `POST /api/auth/users` - Create user
- `DELETE /api/auth/users/:id` - Delete user

### 7. Logging Service ✅
**Location:** Integrated throughout services

**Features:**
- Structured logging
- Function execution logs
- Service logs
- Error tracking
- Log aggregation
- Real-time log streaming

**API:**
- `GET /api/functions/logs` - Function execution logs
- `GET /api/services/:id/logs` - Service logs

### 8. Dashboard UI ✅
**Location:** `frontend/src/pages/`

**Features:**
- Service management
- Function creation and execution
- Storage browser
- Cluster monitoring
- Plugin catalog
- User management
- Real-time updates

**Pages:**
- Dashboard - System overview
- Services - Service management
- Functions - Function execution
- Storage - Storage management
- Cluster - Cluster status
- Plugins - Plugin catalog
- Users - User management
- Compute - Compute runtime

### 9. Plugin Loader ✅
**Location:** `backend/src/plugins/`

**Features:**
- Plugin discovery
- Manifest-based configuration
- Hot enable/disable
- Contribution system:
  - HTTP routes
  - Dashboard widgets
  - KV namespaces
  - Cron jobs
- Plugin installation (CLI)

**API:**
- `GET /api/plugins` - List plugins
- `GET /api/plugins/:id` - Get plugin
- `POST /api/plugins/:id/enable` - Enable plugin
- `POST /api/plugins/:id/disable` - Disable plugin

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────┐
│                    Web Dashboard (React)                 │
│              ┌─────────────────────────────┐            │
│              │  Tailwind CSS + Zustand     │            │
│              └─────────────────────────────┘            │
└──────────────────────┬──────────────────────────────────┘
                       │ HTTP/REST
┌──────────────────────┴──────────────────────────────────┐
│              API Gateway (Fastify)                       │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐              │
│  │   Auth   │  │   CORS   │  │  Router  │              │
│  └──────────┘  └──────────┘  └──────────┘              │
└──────────────────────┬──────────────────────────────────┘
                       │
        ┌──────────────┼──────────────┐
        │              │              │
┌───────▼──────┐ ┌────▼─────┐ ┌──────▼──────┐
│   Services   │ │ Compute  │ │   Plugins   │
│              │ │ Runtime  │ │             │
│ • Storage    │ │          │ │ • Routes    │
│ • Queue      │ │ • JS     │ │ • Widgets  │
│ • KV-Store   │ │ • Python │ │ • Cron     │
│ • Event-Bus  │ │ • Sandbox│ │ • Namespace│
│ • Functions  │ │          │ │             │
└───────┬──────┘ └────┬─────┘ └──────┬──────┘
        │              │              │
        └──────────────┼──────────────┘
                       │
        ┌──────────────▼──────────────┐
        │    Storage Abstraction      │
        │  ┌────────┐  ┌──────────┐   │
        │  │ Local  │  │ SQLite   │   │
        │  │   KV   │  │ Engine   │   │
        │  └────────┘  └──────────┘   │
        └──────────────────────────────┘
                       │
        ┌──────────────▼──────────────┐
        │   Local File System         │
        │   /data/                    │
        └──────────────────────────────┘
```

## Data Storage

### Storage Engines
1. **LocalKVEngine** - File-based key-value store
   - JSON files per key
   - Fast reads/writes
   - Simple structure

2. **LocalSQLiteEngine** - SQLite-backed storage
   - ACID transactions
   - Indexed queries
   - Better for complex data

### Data Locations
- `/data/storage.db` - SQLite database
- `/data/kv-storage/` - File-based KV store
- `/data/sandbox/` - Function execution sandboxes
- `/data/keystore.json` - Encrypted key storage
- `/functions/` - User-defined functions
- `/plugins/` - Installed plugins

## Security Features

### Authentication
- Session-based authentication
- Cookie tokens (HttpOnly)
- 24-hour session expiration
- Password hashing (bcrypt, 10 rounds)

### Authorization
- Role-based access control (RBAC)
- Permission matrix per role
- Resource-level permissions
- Tenant isolation

### Encryption
- AES-256-GCM encryption at rest
- OS keychain integration
- Encrypted keystore fallback
- Function code signing (RSA/ECDSA)

### Sandboxing
- VM2 for JavaScript execution
- Subprocess isolation for compute
- Resource limits (CPU, memory)
- Filesystem restrictions

## Cluster Mode

### Features
- UDP multicast discovery
- Raft-like leader election
- Gossip protocol for metadata sync
- Data replication (configurable factor)
- Automatic failover

### Network
- Port 8888: UDP multicast (discovery)
- Port 8889: HTTP cluster communication
- Port 3001: Main API server

## CLI Commands

```bash
# Cluster
node src/cli.js join <ip-address>

# Plugins
node src/cli.js plugin install <path>

# Encryption
node src/cli.js encrypt <file>
node src/cli.js decrypt <file.encrypted>
```

## Configuration

### config.json
```json
{
  "storage": {
    "engine": "sqlite",
    "options": {
      "dbPath": "./data/storage.db"
    }
  },
  "cluster": {
    "enabled": false,
    "replicationFactor": 3,
    "multicastPort": 8888,
    "clusterPort": 8889
  }
}
```

### Environment Variables
- `KEYSTORE_PASSWORD` - Keystore encryption password

## Deployment

### Development
```bash
# Backend
cd backend && pnpm dev

# Frontend
cd frontend && pnpm dev
```

### Production
```bash
# Build frontend
cd frontend && pnpm build

# Build Electron app
cd electron-app && pnpm build
```

### Standalone
- Electron app for desktop
- Node.js binary with pkg
- Docker container (future)

## Testing

### Unit Tests
- Service tests in `services/*/test.js`
- Storage engine tests
- Authentication tests

### Integration Tests
- API endpoint tests
- Function execution tests
- Plugin system tests

## Performance

### Optimizations
- Hot pool for functions (reduces cold starts)
- Connection pooling for SQLite
- Caching for frequently accessed data
- Lazy loading for plugins

### Resource Limits
- Per-function CPU limits
- Per-function memory limits
- Concurrent execution limits
- Queue size limits

## Extensibility

### Plugin System
- Manifest-based configuration
- Multiple contribution types
- Hot reload support
- CLI installation

### Storage Engines
- Pluggable architecture
- Hot-swap support
- Custom engine implementation
- Engine-specific configuration

## Compliance with Requirements

### ✅ 100% Local Execution
- No external API calls
- No internet dependencies
- All data stored locally
- Offline-first design

### ✅ Modular Architecture
- Service-based design
- Clear service boundaries
- Pluggable components
- Dependency injection

### ✅ Deterministic Behavior
- No random external factors
- Reproducible results
- Consistent storage
- Predictable execution

### ✅ Cross-Platform
- macOS support
- Windows support
- Linux support
- Electron packaging

### ✅ Simple CLI + Web UI
- Intuitive CLI commands
- Modern web dashboard
- Easy configuration
- Clear documentation

## Future Enhancements

1. **Additional Storage Engines**
   - LevelDB integration
   - RocksDB support
   - Custom engines

2. **Enhanced Monitoring**
   - Metrics collection
   - Performance dashboards
   - Alerting system

3. **Advanced Features**
   - Function versioning
   - Blue-green deployments
   - A/B testing
   - Rate limiting per user

4. **Developer Experience**
   - Local development tools
   - Function templates
   - Debugging support
   - Testing framework

## Conclusion

Local Cloud In A Box successfully implements all core requirements:

- ✅ All 8 core services implemented
- ✅ 100% local execution (no external dependencies)
- ✅ Modular, extensible architecture
- ✅ Cross-platform support
- ✅ Simple CLI and Web UI
- ✅ Production-ready features (auth, encryption, clustering)

The system is ready for local development, desktop deployment, and can be extended for production use with proper hardening.

