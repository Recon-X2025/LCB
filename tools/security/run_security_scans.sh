#!/bin/bash
# Run Security Scans (Snyk, OWASP, Semgrep)
# Generates unified scan summary

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SECURITY_DIR="$REPO_ROOT/tools/security"
EVIDENCE_DIR="$REPO_ROOT/evidence/security"

mkdir -p "$EVIDENCE_DIR"

echo "🔒 Running Security Scans..."

MISSING_SECRETS=()
SCAN_SUMMARY="$SECURITY_DIR/scan_summary.json"

# Initialize summary
cat > "$SCAN_SUMMARY" <<EOF
{
  "timestamp": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")",
  "scans": {},
  "status": "pending"
}
EOF

# Check for Snyk
if command -v snyk &> /dev/null; then
    if [ -n "${SNYK_TOKEN:-}" ]; then
        echo "📊 Running Snyk scan..."
        cd "$REPO_ROOT"
        snyk test --json > "$EVIDENCE_DIR/snyk-report.json" 2>/dev/null || true
        
        if [ -f "$EVIDENCE_DIR/snyk-report.json" ]; then
            VULN_COUNT=$(jq -r '.vulnerabilities | length' "$EVIDENCE_DIR/snyk-report.json" 2>/dev/null || echo "0")
            jq --arg count "$VULN_COUNT" '.scans.snyk = {status: "completed", vulnerabilities: ($count | tonumber)}' "$SCAN_SUMMARY" > "$SCAN_SUMMARY.tmp"
            mv "$SCAN_SUMMARY.tmp" "$SCAN_SUMMARY"
        fi
    else
        MISSING_SECRETS+=("SNYK_TOKEN")
        jq '.scans.snyk = {status: "skipped", reason: "SNYK_TOKEN not set"}' "$SCAN_SUMMARY" > "$SCAN_SUMMARY.tmp"
        mv "$SCAN_SUMMARY.tmp" "$SCAN_SUMMARY"
    fi
else
    echo "⚠️  Snyk not installed (npm install -g snyk)"
fi

# Check for OWASP Dependency-Check
if command -v dependency-check.sh &> /dev/null || command -v docker &> /dev/null; then
    echo "📊 Running OWASP Dependency-Check..."
    cd "$REPO_ROOT"
    
    if command -v dependency-check.sh &> /dev/null; then
        dependency-check.sh \
            --project "Cloud in a Box" \
            --scan . \
            --format JSON \
            --out "$EVIDENCE_DIR" \
            --properties dependency-check.properties 2>/dev/null || true
    elif command -v docker &> /dev/null; then
        docker run --rm \
            -v "$REPO_ROOT:/src" \
            -v "$EVIDENCE_DIR:/report" \
            owasp/dependency-check \
            --scan /src \
            --format JSON \
            --out /report \
            --project "Cloud in a Box" 2>/dev/null || true
    fi
    
    if [ -f "$EVIDENCE_DIR/dependency-check-report.json" ]; then
        VULN_COUNT=$(jq -r '.dependencies[].vulnerabilities | length' "$EVIDENCE_DIR/dependency-check-report.json" 2>/dev/null | awk '{sum+=$1} END {print sum}' || echo "0")
        jq --arg count "$VULN_COUNT" '.scans.owasp = {status: "completed", vulnerabilities: ($count | tonumber)}' "$SCAN_SUMMARY" > "$SCAN_SUMMARY.tmp"
        mv "$SCAN_SUMMARY.tmp" "$SCAN_SUMMARY"
    fi
else
    echo "⚠️  OWASP Dependency-Check not available"
    jq '.scans.owasp = {status: "skipped", reason: "tool not installed"}' "$SCAN_SUMMARY" > "$SCAN_SUMMARY.tmp"
    mv "$SCAN_SUMMARY.tmp" "$SCAN_SUMMARY"
fi

# Check for Semgrep
if command -v semgrep &> /dev/null; then
    echo "📊 Running Semgrep SAST scan..."
    cd "$REPO_ROOT"
    semgrep --config=.semgrep.yml --json --output="$EVIDENCE_DIR/semgrep-report.json" . 2>/dev/null || true
    
    if [ -f "$EVIDENCE_DIR/semgrep-report.json" ]; then
        FINDING_COUNT=$(jq -r '.results | length' "$EVIDENCE_DIR/semgrep-report.json" 2>/dev/null || echo "0")
        jq --arg count "$FINDING_COUNT" '.scans.semgrep = {status: "completed", findings: ($count | tonumber)}' "$SCAN_SUMMARY" > "$SCAN_SUMMARY.tmp"
        mv "$SCAN_SUMMARY.tmp" "$SCAN_SUMMARY"
    fi
else
    echo "⚠️  Semgrep not installed (pip install semgrep)"
    jq '.scans.semgrep = {status: "skipped", reason: "tool not installed"}' "$SCAN_SUMMARY" > "$SCAN_SUMMARY.tmp"
    mv "$SCAN_SUMMARY.tmp" "$SCAN_SUMMARY"
fi

# Update status
jq '.status = "completed"' "$SCAN_SUMMARY" > "$SCAN_SUMMARY.tmp"
mv "$SCAN_SUMMARY.tmp" "$SCAN_SUMMARY"

# Report missing secrets
if [ ${#MISSING_SECRETS[@]} -gt 0 ]; then
    echo "$(IFS=$'\n'; echo "${MISSING_SECRETS[*]}")" > "$REPO_ROOT/evidence/missing_secrets.txt"
    echo "⚠️  Missing secrets: ${MISSING_SECRETS[*]}"
fi

echo "✅ Security scan summary: $SCAN_SUMMARY"
cat "$SCAN_SUMMARY" | jq '.'

