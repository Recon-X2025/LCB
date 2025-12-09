#!/bin/bash
# SOC2 Evidence Pack Exporter
# Packages evidence artifacts into SOC2-ready zip

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
EVIDENCE_DIR="$REPO_ROOT/evidence"
DATE=$(date +%Y%m%d_%H%M%S)
SOC2_PACK="$EVIDENCE_DIR/soc2_ready_${DATE}.zip"

echo "📦 Creating SOC2 Evidence Pack..."

# Create temp directory
TEMP_DIR=$(mktemp -d)
trap "rm -rf $TEMP_DIR" EXIT

# Collect evidence artifacts
echo "📋 Collecting evidence artifacts..."

# Security evidence
[ -d "$REPO_ROOT/tools/security" ] && cp -r "$REPO_ROOT/tools/security"/*.json "$TEMP_DIR/" 2>/dev/null || true
[ -f "$REPO_ROOT/docs/threat_model.md" ] && cp "$REPO_ROOT/docs/threat_model.md" "$TEMP_DIR/" || true

# Audit logs
[ -d "$REPO_ROOT/data/audit" ] && find "$REPO_ROOT/data/audit" -name "*.log" | head -10 | while read -r f; do
    cp "$f" "$TEMP_DIR/audit_$(basename $f)" 2>/dev/null || true
done

# Test evidence
[ -d "$EVIDENCE_DIR/e2e" ] && find "$EVIDENCE_DIR/e2e" -name "*.xml" -o -name "*.json" | head -5 | while read -r f; do
    cp "$f" "$TEMP_DIR/" 2>/dev/null || true
done

# Chaos test evidence
[ -d "$EVIDENCE_DIR/chaos" ] && find "$EVIDENCE_DIR/chaos" -name "report.json" | while read -r f; do
    cp "$f" "$TEMP_DIR/chaos_$(basename $(dirname $f)).json" 2>/dev/null || true
done

# Backup/restore evidence
[ -d "$EVIDENCE_DIR/backup_restore" ] && find "$EVIDENCE_DIR/backup_restore" -name "report.json" | head -3 | while read -r f; do
    cp "$f" "$TEMP_DIR/backup_$(basename $(dirname $f)).json" 2>/dev/null || true
done

# Create manifest
cat > "$TEMP_DIR/manifest.txt" <<EOF
SOC2 Evidence Pack
Generated: $(date -u +"%Y-%m-%dT%H:%M:%SZ")
Contains:
- Security scan reports
- Threat model
- Audit logs (sample)
- Test evidence
- Chaos test results
- Backup/restore verification
EOF

# Create zip
cd "$TEMP_DIR"
zip -r "$SOC2_PACK" . > /dev/null 2>&1 || tar -czf "${SOC2_PACK%.zip}.tar.gz" .

echo "✅ SOC2 evidence pack created: $SOC2_PACK"

