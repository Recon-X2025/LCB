# Local Cloud in a Box

A local-first cloud management platform under active stabilization. The current target is a narrow internal V1 for proving core identity, application, storage, backup and monitoring workflows inside one company. It is not yet a production-ready general-purpose cloud platform.

## 🚀 Quick Start

### Prerequisites

- Node.js 20+
- pnpm 9.15.9+
- macOS 10.15+, Windows 10+, or Linux (Ubuntu 20.04+)

### Installation

```bash
# Clone repository
git clone <repository-url>
cd "Cloud in a Box"

# Install dependencies
pnpm install

# Start development servers
pnpm dev
```

The application will be available at:
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3001
- **API Docs**: http://localhost:3001/docs (when enabled)

### First-Time Setup

Set the initial administrator credentials before the first backend startup:

```bash
export LCB_BOOTSTRAP_ADMIN_USERNAME=admin
export LCB_BOOTSTRAP_ADMIN_PASSWORD="$(openssl rand -hex 24)"
export LCB_CORS_ORIGINS="http://localhost:5173"
pnpm dev
```

The backend creates the administrator only when the identity store is empty. Remove both bootstrap variables after the first account is created. For deployment and key-provisioning details, see [backend/SECURITY-SETUP.md](./backend/SECURITY-SETUP.md).

## 📦 Project Structure

```
Cloud in a Box/
├── backend/          # Node.js backend service
├── frontend/         # React frontend application
├── electron-app/     # Electron desktop wrapper
├── cli/              # Command-line tools
├── plugins/          # Plugin examples
├── docs/             # Documentation
├── sdks/             # SDK packages (Node.js, Python, Frontend)
├── benchmarks/       # Performance benchmarks
└── scripts/          # Build and utility scripts
```

## 🛠️ Development

### Running Locally

```bash
# Start all services
pnpm dev

# Start individual services
pnpm dev:backend      # Backend only
pnpm dev:frontend     # Frontend only

# Run tests
pnpm test             # All tests
pnpm test:backend     # Backend tests
pnpm test:frontend    # Frontend tests

# Lint and format
pnpm lint             # Check linting
pnpm lint:fix         # Fix linting issues
pnpm format           # Format code

# Generate documentation
pnpm docs:api         # Generate OpenAPI spec
pnpm docs:runbook     # Generate runbook PDF
```

### Testing

```bash
# Run all tests
pnpm test

# Run with coverage
pnpm test:coverage

# Watch mode
pnpm test:watch
```

### Building

```bash
# Build frontend
pnpm build:frontend

# Build Electron app
pnpm build:electron

# Build installers
pnpm build:installer        # All platforms
pnpm build:installer:mac    # macOS only
pnpm build:installer:win    # Windows only
pnpm build:installer:linux  # Linux only
```

## 📚 Documentation

- **Master Blueprint**: [MASTER_BLUEPRINT.md](./MASTER_BLUEPRINT.md)
- **API Documentation**: [docs/openapi.json](./docs/openapi.json)
- **Enterprise Runbook**: [docs/ENTERPRISE_RUNBOOK.md](./docs/ENTERPRISE_RUNBOOK.md)
- **Plugin Lifecycle**: [backend/docs/PLUGIN_LIFECYCLE.md](./backend/docs/PLUGIN_LIFECYCLE.md)

### API Documentation

- **OpenAPI Spec**: `docs/openapi.json`
- **Postman Collection**: `docs/postman-collection.json`
- **Swagger UI**: Available at `/docs` endpoint (when enabled)

## 🏗️ Architecture

### Core Components

- **Storage Layer**: Pluggable storage engines (SQLite, Local File, Encrypted, Replicated)
- **Compute Runtime**: Sandboxed function execution (Node.js, Python)
- **Service Loader**: Dynamic service loading and hot-swapping
- **Plugin System**: Extensible plugin architecture
- **Cluster Mode**: Multi-node deployment with replication
- **Security**: RBAC, encryption, audit logging, SSO, 2FA

### Technology Stack

- **Backend**: Node.js (ESM) + Fastify
- **Frontend**: React + Vite + Tailwind CSS
- **Desktop**: Electron
- **Testing**: Vitest
- **Linting**: ESLint + Prettier
- **Package Manager**: pnpm workspaces

## 🎯 Internal V1 Scope

The first internal release is being narrowed to these core workflows:

- Identity, login and role-based access
- Container application lifecycle management
- Storage and file/object access
- Full local backups of shared storage and uploaded files, with restore
- Basic health, resource and log monitoring

The following areas are deferred until the core path is stable and reviewed: arbitrary function execution, event-bus and queue services, scheduled backup execution, backup replication, federation, blockchain, IoT, CDN/edge, marketplace, billing, clustering, plugins and advanced multi-tenancy.

The [MASTER_BLUEPRINT.md](./MASTER_BLUEPRINT.md) remains the broader roadmap; roadmap phase labels are not a statement of production readiness.

## 🔒 Security

- **Authentication**: Opaque session IDs in HttpOnly cookies; Secure cookies in production
- **Authorization**: RBAC plus policy checks; policy infrastructure errors fail closed
- **CORS**: Credentialed requests are restricted to explicit origins
- **Initial access**: First administrator is bootstrapped from environment credentials only
- **Function execution**: Disabled in Internal V1 until a real isolation boundary is available
- **Secrets and runtime data**: Provision outside Git; `data/` and `backend/data/` are ignored
- **Licensing**: License issuance and signing are outside the Internal V1 startup profile

## 🧪 Testing

- **Framework**: Vitest for the maintained backend and frontend suites
- **Backend scope**: Focused Internal V1 auth, API, storage, backup and policy regression tests; legacy suites for deferred modules are not yet migrated
- **Coverage**: Reports are generated; there is no enforced minimum threshold yet
- **CI**: Lint, unit tests, security/dependency scans, SBOM, container build and integration checks

## 📊 Performance

- CI runs smoke benchmarks for snapshot and backup operations
- The workflow currently verifies that benchmark operations complete; it does not claim regression detection until a committed baseline is established
- Historical benchmark figures are indicative only and are not production service-level objectives

## 🚢 Deployment

### Supported Platforms

- **macOS**: 10.15+ (x64, arm64) - `.dmg` installer
- **Windows**: 10+ (x64) - `.exe` installer
- **Linux**: Ubuntu 20.04+, Debian 11+ (x64) - `.AppImage`, `.deb`

### Installation

1. Download installer for your platform
2. Run installer
3. Launch application
4. Complete onboarding wizard

## 🛠️ CLI Tools

```bash
# Support bundle
localcloud support bundle output.zip

# Backup
localcloud backup create my-backup
localcloud backup restore my-backup

# Snapshot
localcloud snapshot create my-snapshot
localcloud snapshot restore my-snapshot

# Status
localcloud status
```

## 📝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Run linting and tests
6. Submit a pull request

See [CONTRIBUTING.md](./CONTRIBUTING.md) for detailed guidelines.

## 📄 License

Proprietary - See LICENSE file

## 🆘 Support

- **Documentation**: `docs/`
- **Issues**: GitHub Issues
- **Support Bundle**: `localcloud support bundle`
- **Runbook**: [docs/ENTERPRISE_RUNBOOK.md](./docs/ENTERPRISE_RUNBOOK.md)

## 🎯 Roadmap

- Multi-region support
- Advanced analytics
- Machine learning integration
- Edge computing support
- Advanced networking features

---

**Version**: 1.0.0  
**Last Updated**: 2024
