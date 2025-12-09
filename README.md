# Local Cloud in a Box

A comprehensive, self-contained cloud platform that runs entirely on local infrastructure. Provides enterprise-grade features including compute, storage, networking, security, compliance, and observability.

## 🚀 Quick Start

### Prerequisites

- Node.js 20+
- pnpm 8+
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

1. Launch the application
2. Complete the onboarding wizard:
   - Create admin account
   - Configure tenant
   - Select storage engine
   - Set policy profile
3. Start using Local Cloud in a Box!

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

## 📋 Phase Mapping

### Completed Phases (1-30)

| Phase | Feature | Status |
|-------|---------|--------|
| 1-5 | Core Infrastructure | ✅ Complete |
| 6-10 | Advanced Features | ✅ Complete |
| 11-15 | Enterprise Features | ✅ Complete |
| 16-20 | Operations | ✅ Complete |
| 21-25 | Security & Compliance | ✅ Complete |
| 26-30 | Enterprise Readiness | ✅ Complete |

See [MASTER_BLUEPRINT.md](./MASTER_BLUEPRINT.md) for detailed phase breakdown.

## 🔒 Security

- **Secrets Management**: keytar + encrypted keystore fallback
- **Encryption**: AES-256-GCM for data at rest
- **Authentication**: Session-based + TOTP 2FA + SSO (SAML/OIDC)
- **Authorization**: Role-based access control (RBAC)
- **Audit Logging**: Comprehensive audit trail
- **Input Validation**: All API endpoints validated

## 🧪 Testing

- **Framework**: Vitest (unified for backend and frontend)
- **Coverage**: Minimum 80% for core modules
- **Types**: Unit tests + Integration tests
- **CI**: Automated testing on every push/PR

## 📊 Performance

- **API Latency**: P95 < 100ms for most endpoints
- **Throughput**: > 1000 ops/sec for KV operations
- **Memory**: < 500MB baseline, < 2GB under load
- **Startup Time**: < 5 seconds

See [benchmarks/PERFORMANCE_REPORT.md](./benchmarks/PERFORMANCE_REPORT.md) for detailed benchmarks.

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
