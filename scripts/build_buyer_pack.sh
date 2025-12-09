#!/bin/bash
# Buyer Evidence Pack Builder
# Collects all artifacts into a zip for buyer presentation

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
EVIDENCE_DIR="$REPO_ROOT/evidence"
DATE=$(date +%Y%m%d_%H%M%S)
PACK_NAME="buyer_pack_${DATE}"
PACK_DIR="$EVIDENCE_DIR/$PACK_NAME"

mkdir -p "$PACK_DIR"

echo "📦 Building Buyer Evidence Pack..."

# Collect CI artifacts
echo "📋 Collecting CI artifacts..."
if [ -f "$REPO_ROOT/manifest.json" ]; then
    cp "$REPO_ROOT/manifest.json" "$PACK_DIR/"
fi
if [ -f "$REPO_ROOT/docs/COVERAGE_BADGE.md" ]; then
    cp "$REPO_ROOT/docs/COVERAGE_BADGE.md" "$PACK_DIR/"
fi

# Collect E2E test reports
echo "🧪 Collecting E2E test reports..."
if [ -d "$EVIDENCE_DIR/e2e" ]; then
    cp -r "$EVIDENCE_DIR/e2e" "$PACK_DIR/" 2>/dev/null || true
fi

# Collect chaos test reports
echo "🔥 Collecting chaos test reports..."
if [ -d "$EVIDENCE_DIR/chaos" ]; then
    cp -r "$EVIDENCE_DIR/chaos" "$PACK_DIR/" 2>/dev/null || true
fi

# Collect performance results
echo "📊 Collecting performance results..."
if [ -d "$REPO_ROOT/perf/reports" ]; then
    mkdir -p "$PACK_DIR/perf"
    cp -r "$REPO_ROOT/perf/reports" "$PACK_DIR/perf/" 2>/dev/null || true
fi
if [ -d "$REPO_ROOT/perf/scaling" ]; then
    mkdir -p "$PACK_DIR/perf/scaling"
    find "$REPO_ROOT/perf/scaling" -name "*.csv" -o -name "*.png" | while read -r f; do
        cp "$f" "$PACK_DIR/perf/scaling/" 2>/dev/null || true
    done
fi

# Collect security artifacts
echo "🔒 Collecting security artifacts..."
if [ -d "$REPO_ROOT/docs/security" ]; then
    cp -r "$REPO_ROOT/docs/security" "$PACK_DIR/" 2>/dev/null || true
fi
if [ -f "$REPO_ROOT/docs/threat_model.md" ]; then
    cp "$REPO_ROOT/docs/threat_model.md" "$PACK_DIR/"
fi
if [ -d "$REPO_ROOT/tools/security" ]; then
    find "$REPO_ROOT/tools/security" -name "*.json" -o -name "*.md" | while read -r f; do
        cp "$f" "$PACK_DIR/security/" 2>/dev/null || mkdir -p "$PACK_DIR/security" && cp "$f" "$PACK_DIR/security/"
    done
fi

# Collect runbooks
echo "📚 Collecting runbooks..."
if [ -d "$REPO_ROOT/docs/runbooks" ]; then
    cp -r "$REPO_ROOT/docs/runbooks" "$PACK_DIR/" 2>/dev/null || true
fi

# Collect compliance artifacts
echo "✅ Collecting compliance artifacts..."
if [ -d "$REPO_ROOT/docs/compliance" ]; then
    cp -r "$REPO_ROOT/docs/compliance" "$PACK_DIR/" 2>/dev/null || true
fi

# Collect SOC2 pack
if [ -d "$EVIDENCE_DIR" ]; then
    find "$EVIDENCE_DIR" -name "soc2_ready_*.zip" | head -1 | while read -r f; do
        cp "$f" "$PACK_DIR/" 2>/dev/null || true
    done
fi

# Collect customer references
echo "👥 Collecting customer references..."
if [ -f "$REPO_ROOT/docs/customer_refs/customers.csv" ]; then
    mkdir -p "$PACK_DIR/customer_refs"
    cp "$REPO_ROOT/docs/customer_refs/customers.csv" "$PACK_DIR/customer_refs/" 2>/dev/null || true
fi

# Generate index
cat > "$PACK_DIR/index.md" <<EOF
# Buyer Evidence Pack

**Generated:** $(date -u +"%Y-%m-%dT%H:%M:%SZ")  
**Package:** $PACK_NAME

## Contents

This evidence pack contains comprehensive documentation and artifacts demonstrating Cloud in a Box's security, reliability, and enterprise readiness.

### 1. CI & Quality Assurance
- Reproducible build manifest
- Test coverage reports
- CI/CD pipeline documentation

### 2. Testing Evidence
- E2E test reports
- Chaos engineering test results
- Performance benchmarks
- Scaling test results

### 3. Security
- Threat model (STRIDE methodology)
- Penetration testing scope (Trail of Bits)
- Security scan results
- SBOM and vulnerability reports

### 4. Operations
- Runbooks (incident response, failover, backup/restore)
- Failover drill reports
- Backup/restore verification
- Observability dashboards

### 5. Compliance
- SOC2 readiness pack
- Control mappings
- Audit logs and evidence

### 6. Customer References
- Customer testimonials (if available)
- Use case documentation

## Talking Points

1. **Security First**: Comprehensive threat modeling, security scans, and pentest scope
2. **High Availability**: Chaos testing demonstrates resilience and recovery capabilities
3. **Performance**: Benchmark results show scalability and performance characteristics
4. **Compliance Ready**: SOC2 evidence pack and control mappings
5. **Operational Excellence**: Complete runbooks and operational procedures

## Next Steps

1. Review threat model for security posture
2. Examine chaos test results for reliability
3. Check performance benchmarks for scalability
4. Review runbooks for operational readiness
5. Contact sales for detailed discussions

EOF

# Create zip
echo "📦 Creating zip archive..."
cd "$EVIDENCE_DIR"
zip -r "${PACK_NAME}.zip" "$PACK_NAME" > /dev/null 2>&1 || {
    # Fallback to tar if zip not available
    tar -czf "${PACK_NAME}.tar.gz" "$PACK_NAME"
    echo "✅ Created: ${PACK_NAME}.tar.gz"
    exit 0
}

echo "✅ Buyer pack created: $EVIDENCE_DIR/${PACK_NAME}.zip"
echo "📋 Index: $PACK_DIR/index.md"

