#!/bin/bash
# SBOM Generation and Container Scanning Script
# Generates CycloneDX SBOM and runs Trivy on container image

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
SECURITY_DIR="$REPO_ROOT/tools/security"
IMAGE_NAME="${IMAGE_NAME:-ghcr.io/karthik-iyer/cloud-in-a-box:latest}"

mkdir -p "$SECURITY_DIR"

echo "📦 Generating SBOM and scanning container image..."

# Generate SBOM for source code
echo "📋 Generating source SBOM..."
if command -v cyclonedx-npm &> /dev/null; then
    cd "$REPO_ROOT"
    cyclonedx-npm --output-file "$SECURITY_DIR/sbom.json" || {
        echo "⚠️  cyclonedx-npm failed, trying alternative..."
        npm list --json | jq '{bomFormat: "CycloneDX", specVersion: "1.4", components: [.dependencies]}' > "$SECURITY_DIR/sbom.json" || true
    }
elif command -v npm &> /dev/null; then
    cd "$REPO_ROOT"
    npm list --all --json | jq '{
        bomFormat: "CycloneDX",
        specVersion: "1.4",
        components: [.dependencies | to_entries[] | {
            name: .key,
            version: .value.version,
            type: "library"
        }]
    }' > "$SECURITY_DIR/sbom.json"
else
    echo "⚠️  npm not found - skipping SBOM generation"
fi

# Scan container image with Trivy
echo "🔍 Scanning container image: $IMAGE_NAME..."
if command -v trivy &> /dev/null; then
    trivy image --format json --output "$SECURITY_DIR/vuln_report.json" "$IMAGE_NAME" || {
        echo "⚠️  Trivy scan failed - image may not be available locally"
    }
    
    trivy image --severity HIGH,CRITICAL "$IMAGE_NAME" > "$SECURITY_DIR/vuln_summary.txt" 2>&1 || true
else
    echo "⚠️  Trivy not installed - skipping container scan"
    echo "Install: https://aquasecurity.github.io/trivy/latest/getting-started/installation/"
fi

# Generate risk summary
echo "📊 Generating risk summary..."
cat > "$SECURITY_DIR/risk_summary.md" <<EOF
# Security Risk Summary

**Generated**: $(date -u +"%Y-%m-%dT%H:%M:%SZ")  
**Image**: $IMAGE_NAME

## SBOM Status

$([ -f "$SECURITY_DIR/sbom.json" ] && echo "✅ SBOM generated successfully" || echo "❌ SBOM generation failed")

## Vulnerability Scan Status

$([ -f "$SECURITY_DIR/vuln_report.json" ] && echo "✅ Vulnerability scan completed" || echo "⚠️  Vulnerability scan not available")

## High/Critical Vulnerabilities

\`\`\`
$(cat "$SECURITY_DIR/vuln_summary.txt" 2>/dev/null || echo "No vulnerabilities found or scan not completed")
\`\`\`

## Recommendations

1. Review SBOM for unexpected dependencies
2. Address HIGH and CRITICAL vulnerabilities immediately
3. Update base image if vulnerabilities are present
4. Re-scan after applying patches
5. Enable automated scanning in CI/CD pipeline

## Files Generated

- \`sbom.json\`: CycloneDX SBOM
- \`vuln_report.json\`: Trivy vulnerability report (JSON)
- \`vuln_summary.txt\`: Trivy vulnerability summary
- \`risk_summary.md\`: This file
EOF

echo "✅ SBOM and scan complete"
echo "📁 Files in: $SECURITY_DIR"
ls -lh "$SECURITY_DIR"

