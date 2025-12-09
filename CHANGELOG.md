# Changelog

All notable changes to Local Cloud in a Box will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2024

### Added - Master Blueprint & Standardization

- **Master Blueprint**: Comprehensive project blueprint document
- **Testing Framework**: Vitest configured for both backend and frontend
- **Linting & Formatting**: ESLint + Prettier configuration
- **API Documentation**: OpenAPI 3.0 spec generation and Postman collection
- **CI/CD Pipeline**: GitHub Actions workflow with tests, linting, and coverage
- **Documentation**: Comprehensive README with setup and development guides

### Testing

- Vitest test framework for unified testing
- Unit test examples for storage engines
- Integration test examples for API routes
- Component test examples for React components
- Coverage thresholds: 80% backend, 70% frontend

### Code Quality

- ESLint configuration with recommended rules
- Prettier for consistent code formatting
- Pre-commit hooks ready (optional)
- CI enforcement of linting and formatting

### Documentation

- OpenAPI 3.0 specification generator
- Postman collection generator
- Comprehensive README with quick start
- Master Blueprint document
- API documentation scripts

### CI/CD

- GitHub Actions workflow
- Automated testing on push/PR
- Lint checking
- Coverage reporting
- Performance benchmarks (optional)

---

## Previous Phases (1-30)

### Phase 1-5: Core Infrastructure
- Service loader, plugin system, storage abstraction
- KV store, queue, file storage, event bus
- Function runner, compute runtime

### Phase 6-10: Advanced Features
- Cluster mode, RBAC, encryption
- Monitoring, versioning, secrets
- Container runtime, package manager

### Phase 11-15: Enterprise Features
- Billing, automation, snapshots
- SSO (SAML/OIDC), 2FA, audit logging
- Policy engine, compliance profiles

### Phase 16-20: Operations
- Tiered storage, snapshots, HA
- Observability, alerts, backups
- Replication, immutable logs

### Phase 21-25: Security & Compliance
- Secrets manager, KMS abstraction
- SDKs, extension points
- Performance optimization

### Phase 26-30: Enterprise Readiness
- Performance & scalability
- Packaging, licensing, onboarding
- Support tooling, runbooks

---

[1.0.0]: https://github.com/localcloud/box/releases/tag/v1.0.0

