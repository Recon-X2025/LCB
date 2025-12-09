# Deployment Guide
## Phases 61-100

This guide covers deployment procedures for all phases.

## Prerequisites

- Node.js 18+ installed
- Docker installed (for containerized services)
- SQLite3 available
- Sufficient disk space (minimum 10GB recommended)

## Basic Deployment

### 1. Installation

```bash
# Clone repository
git clone <repository-url>
cd local-cloud-in-a-box

# Install dependencies
npm install

# Build
npm run build
```

### 2. Configuration

Create `config.json`:

```json
{
  "port": 3000,
  "database": {
    "path": "./data/database.sqlite"
  },
  "storage": {
    "path": "./data/storage"
  },
  "cluster": {
    "enabled": false
  }
}
```

### 3. Environment Variables

Set required environment variables (see `ENVIRONMENT_VARIABLES.md`):

```bash
export PORT=3000
export NODE_ENV=production
export LOG_LEVEL=info
```

### 4. Start Server

```bash
npm start
```

## Phase-Specific Deployment

### Phase 61: Multi-Tenancy

Enable multi-tenancy:

```bash
export TENANT_ISOLATION_LEVEL=enhanced
export TENANT_QUOTA_ENABLED=true
export TENANT_BILLING_ENABLED=true
```

### Phase 62: High Availability

Configure HA:

```bash
export HA_ENABLED=true
export HA_MODE=active-passive
export HA_NODE_ID=node-1
export HA_CLUSTER_PORT=8889
```

### Phase 63: Performance Monitoring

Enable monitoring:

```bash
export PERFORMANCE_MONITORING_ENABLED=true
export PERFORMANCE_METRICS_RETENTION_DAYS=30
```

### Phase 64: Security Hardening

Enable security features:

```bash
export ZERO_TRUST_ENABLED=true
export MTLS_ENABLED=true
export SECURITY_AUDIT_INTERVAL_HOURS=24
```

### Phase 65: Backup & Recovery

Configure backups:

```bash
export BACKUP_ENABLED=true
export BACKUP_INTERVAL_HOURS=6
export BACKUP_RETENTION_DAYS=30
export RPO_TARGET_HOURS=1
export RTO_TARGET_HOURS=4
```

### Phase 66: Rate Limiting

Enable rate limiting:

```bash
export RATE_LIMITING_ENABLED=true
export RATE_LIMIT_DEFAULT_RPS=100
```

### Phase 67: Observability

Enable observability:

```bash
export OBSERVABILITY_ENABLED=true
export TRACE_RETENTION_DAYS=7
export LOG_AGGREGATION_ENABLED=true
```

### Phase 68: Beta Program

Enable beta program:

```bash
export BETA_PROGRAM_ENABLED=true
export BETA_MAX_USERS=100
```

### Phase 69: SSO

Enable SSO:

```bash
export SSO_ENABLED=true
export SSO_SAML_ENABLED=true
export SSO_OIDC_ENABLED=true
```

### Phase 70: Compliance

Set compliance mode:

```bash
export COMPLIANCE_MODE=HIPAA
export COMPLIANCE_AUDIT_ENABLED=true
```

### Phase 71: Multi-Region

Configure regions:

```bash
export REGION_ID=us-east
export REGION_NAME=US East
export MULTI_REGION_ENABLED=true
```

### Phase 72: Marketplace

Enable marketplace:

```bash
export MARKETPLACE_ENABLED=true
export MARKETPLACE_PLUGIN_PATH=./data/plugins
```

### Phases 85-88: ML Platform

Enable ML platform:

```bash
export ML_PLATFORM_ENABLED=true
export ML_TRAINING_ENABLED=true
export ML_INFERENCE_ENABLED=true
export ML_FEDERATED_ENABLED=true
```

## Docker Deployment

### Dockerfile

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

### Docker Compose

```yaml
version: '3.8'
services:
  localcloud:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
    volumes:
      - ./data:/app/data
```

## Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Configure secure secrets
- [ ] Enable HTTPS/TLS
- [ ] Set up monitoring
- [ ] Configure backups
- [ ] Enable security features
- [ ] Set resource limits
- [ ] Configure logging
- [ ] Set up alerting
- [ ] Test disaster recovery

## Scaling

### Horizontal Scaling

1. Deploy multiple instances
2. Configure load balancer
3. Enable HA mode
4. Configure shared storage

### Vertical Scaling

1. Increase CPU/memory
2. Optimize database
3. Enable caching
4. Tune performance settings

## Monitoring

### Health Checks

```bash
curl http://localhost:3000/health
```

### Metrics

Access metrics endpoint:

```bash
curl http://localhost:3000/api/performance/metrics
```

## Troubleshooting

### Common Issues

1. **Port already in use**: Change `PORT` environment variable
2. **Database locked**: Check for concurrent access
3. **Out of memory**: Increase memory limits
4. **Disk full**: Clean up old backups/logs

### Logs

Check logs:

```bash
tail -f logs/app.log
```

---

*Deployment guide for Phases 61-100*  
*Last Updated: 2025-01-01*

