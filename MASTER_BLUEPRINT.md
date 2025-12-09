# Master Blueprint: Local Cloud in a Box

## Project Overview

**Local Cloud in a Box (LCB)** is a comprehensive, self-contained cloud platform that runs entirely on local infrastructure. It provides enterprise-grade features including compute, storage, networking, security, compliance, and observability - all packaged for easy deployment.

## Architecture

### Technology Stack

- **Backend**: Node.js (ESM) with Fastify
- **Frontend**: React + Vite + Tailwind CSS
- **Desktop**: Electron for cross-platform packaging
- **Storage**: Pluggable storage layer (SQLite, Local File, Encrypted, Replicated)
- **Testing**: Vitest (unified for backend and frontend)
- **Linting**: ESLint + Prettier
- **Documentation**: JSDoc + OpenAPI/Swagger
- **Package Manager**: pnpm workspaces

### Repository Structure

```
Cloud in a Box/
├── backend/              # Node.js backend service
│   ├── src/
│   │   ├── core/         # Core services (storage, functions, etc.)
│   │   ├── api/          # API routes
│   │   ├── auth/         # Authentication & authorization
│   │   ├── cluster/      # Cluster management
│   │   ├── monitoring/   # Metrics & monitoring
│   │   ├── compliance/   # Policy engine
│   │   └── ...
│   ├── tests/            # Backend tests
│   └── package.json
├── frontend/             # React frontend
│   ├── src/
│   │   ├── pages/        # Page components
│   │   ├── components/    # Reusable components
│   │   └── api/          # API client
│   ├── tests/            # Frontend tests
│   └── package.json
├── electron-app/         # Electron wrapper
│   └── package.json
├── cli/                  # CLI tools
│   └── package.json
├── plugins/              # Plugin examples
│   └── package.json
├── docs/                 # Documentation
├── sdks/                 # SDK packages
│   ├── nodejs/
│   ├── python/
│   └── frontend/
├── benchmarks/           # Performance benchmarks
├── .github/
│   └── workflows/       # CI/CD pipelines
├── package.json          # Root workspace config
└── pnpm-workspace.yaml
```

## Standards & Constraints

### Code Quality

1. **Language**: 
   - Backend: Node.js ESM (`.js` files)
   - Frontend: React with TypeScript optional
   - Use JSDoc for type documentation

2. **Testing**:
   - Framework: Vitest (unified)
   - Coverage: Minimum 80% for core modules
   - Types: Unit tests + Integration tests
   - Location: `tests/` directory in each package

3. **Linting & Formatting**:
   - ESLint with recommended rules
   - Prettier for code formatting
   - Pre-commit hooks (optional)
   - CI enforcement

4. **Security**:
   - Secrets: Never plaintext, use keytar/encrypted keystore
   - Encryption: AES-256-GCM for storage
   - Input validation: All API endpoints
   - RBAC: Role-based access control
   - Audit logging: All security events

### Documentation

1. **API Documentation**:
   - OpenAPI 3.0 spec (auto-generated)
   - Postman/Insomnia collection
   - Interactive Swagger UI

2. **Code Documentation**:
   - JSDoc for all public APIs
   - README per package
   - Architecture diagrams (Mermaid)

3. **User Documentation**:
   - Setup guide
   - Phase mapping (features per phase)
   - API reference
   - Troubleshooting guide

### CI/CD

1. **GitHub Actions**:
   - Test suite (unit + integration)
   - Lint check
   - Type checking (if TypeScript)
   - Performance benchmarks (optional)
   - Coverage reports

2. **Release Process**:
   - Semantic versioning
   - Changelog generation
   - Release notes per phase

## Phase Mapping

### Completed Phases (1-30)

1. **Phase 1-5**: Core Infrastructure
   - Service loader, plugin system, storage abstraction
   - KV store, queue, file storage, event bus
   - Function runner, compute runtime

2. **Phase 6-10**: Advanced Features
   - Cluster mode, RBAC, encryption
   - Monitoring, versioning, secrets
   - Container runtime, package manager

3. **Phase 11-15**: Enterprise Features
   - Billing, automation, snapshots
   - SSO (SAML/OIDC), 2FA, audit logging
   - Policy engine, compliance profiles

4. **Phase 16-20**: Operations
   - Tiered storage, snapshots, HA
   - Observability, alerts, backups
   - Replication, immutable logs

5. **Phase 21-25**: Security & Compliance
   - Secrets manager, KMS abstraction
   - SDKs, extension points
   - Performance optimization

6. **Phase 26-30**: Enterprise Readiness
   - Performance & scalability
   - Packaging, licensing, onboarding
   - Support tooling, runbooks

### Future Phases (31+)

- Multi-region support
- Advanced analytics
- Machine learning integration
- Edge computing support
- Advanced networking features

## Development Workflow

### Local Setup

```bash
# Install dependencies
pnpm install

# Start development
pnpm dev                    # Start backend + frontend
pnpm dev:backend           # Backend only
pnpm dev:frontend          # Frontend only

# Run tests
pnpm test                  # All tests
pnpm test:backend         # Backend tests
pnpm test:frontend        # Frontend tests

# Lint & format
pnpm lint                  # Check linting
pnpm format               # Format code

# Build
pnpm build                # Build all packages
pnpm build:installer      # Build Electron installers
```

### Testing Strategy

1. **Unit Tests**: Test individual functions/modules
2. **Integration Tests**: Test API endpoints and service interactions
3. **E2E Tests**: Test complete user workflows (optional)
4. **Performance Tests**: Benchmark critical paths

### Code Review Checklist

- [ ] Tests added/updated
- [ ] Linting passes
- [ ] Documentation updated
- [ ] Security considerations addressed
- [ ] Performance impact assessed
- [ ] Backward compatibility maintained

## Security Standards

1. **Secrets Management**:
   - Use `keytar` for OS keychain
   - Fallback to encrypted keystore
   - Never log secrets
   - Rotate keys regularly

2. **Input Validation**:
   - Validate all API inputs
   - Sanitize user-provided data
   - Use parameterized queries
   - Rate limiting on public endpoints

3. **Authentication**:
   - Session-based auth
   - TOTP 2FA support
   - SSO (SAML/OIDC)
   - Token-based API access

4. **Encryption**:
   - AES-256-GCM for data at rest
   - TLS for data in transit
   - RSA/ECDSA for signing
   - Key rotation policies

## Performance Targets

- **API Latency**: P95 < 100ms for most endpoints
- **Throughput**: > 1000 ops/sec for KV operations
- **Memory**: < 500MB baseline, < 2GB under load
- **Startup Time**: < 5 seconds
- **Snapshot Creation**: < 30 seconds for 1GB data

## Deployment

### Supported Platforms

- **macOS**: 10.15+ (x64, arm64)
- **Windows**: 10+ (x64)
- **Linux**: Ubuntu 20.04+, Debian 11+ (x64)

### Installation Methods

1. **Electron Installer**: `.dmg`, `.exe`, `.AppImage`, `.deb`
2. **Docker**: Container image (future)
3. **Kubernetes**: Helm chart (future)
4. **Manual**: Node.js installation

## Monitoring & Observability

- **Metrics**: Prometheus format
- **Tracing**: Lightweight distributed tracing
- **Logging**: Structured JSON logs
- **Alerts**: Configurable alert rules
- **Dashboards**: Built-in monitoring UI

## License

Proprietary - See LICENSE file

## Contributing

See CONTRIBUTING.md for guidelines

## Support

- Documentation: `docs/`
- Issues: GitHub Issues
- Support Bundle: `localcloud support bundle`

---

**Last Updated**: 2025
**Version**: 1.0.0

