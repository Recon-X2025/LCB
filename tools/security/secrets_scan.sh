#!/bin/bash
# Secrets Audit Script (trufflehog/git-secrets)

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
REPORTS_DIR="$REPO_ROOT/reports"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p "$REPORTS_DIR"

echo "🔍 Running Secrets Audit..."

# Check for trufflehog
if command -v trufflehog &> /dev/null; then
    echo "📊 Running TruffleHog scan..."
    trufflehog filesystem "$REPO_ROOT" \
        --json \
        --output "$REPORTS_DIR/secrets_audit_${DATE}.json" || true
elif command -v git-secrets &> /dev/null; then
    echo "📊 Running git-secrets scan..."
    cd "$REPO_ROOT"
    git-secrets --scan -r . > "$REPORTS_DIR/secrets_audit_${DATE}.txt" 2>&1 || true
else
    echo "⚠️  Neither trufflehog nor git-secrets found"
    echo "Install: pip install trufflehog or brew install git-secrets"
    # Create placeholder report
    echo '{"findings": [], "status": "tools_not_available"}' > "$REPORTS_DIR/secrets_audit_${DATE}.json"
fi

# Generate remediation playbook
python3 <<EOF > "$REPORTS_DIR/secrets_remediation_playbook.md"
# Secrets Remediation Playbook

**Generated:** $(date -u +"%Y-%m-%dT%H:%M:%SZ")

## Findings Summary

Review the audit report: \`secrets_audit_${DATE}.json\`

## Remediation Steps

1. **Identify Secrets**
   - Review all findings in the audit report
   - Classify by severity (API keys, passwords, tokens, etc.)

2. **Immediate Actions**
   - Rotate any exposed credentials immediately
   - Revoke compromised API keys/tokens
   - Update secrets in secret management systems

3. **Code Cleanup**
   - Remove hardcoded secrets from code
   - Move secrets to environment variables or secret stores
   - Use secret scanning in pre-commit hooks

4. **Prevention**
   - Set up git-secrets or trufflehog in CI/CD
   - Add pre-commit hooks
   - Regular audits (monthly recommended)

## Secret Management Best Practices

- Use environment variables for development
- Use secret management systems for production (HashiCorp Vault, AWS Secrets Manager, etc.)
- Never commit secrets to version control
- Rotate secrets regularly
- Use least-privilege access

## Tools

- **TruffleHog**: \`pip install trufflehog\`
- **git-secrets**: \`brew install git-secrets\` or \`git clone https://github.com/awslabs/git-secrets\`
EOF

echo "✅ Secrets audit complete"
echo "📊 Report: $REPORTS_DIR/secrets_audit_${DATE}.json"
echo "📋 Playbook: $REPORTS_DIR/secrets_remediation_playbook.md"

