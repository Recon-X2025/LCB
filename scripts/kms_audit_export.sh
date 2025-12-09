#!/bin/bash
# KMS Audit Export Script Template
# Extracts KMS rotation/access events (provider-agnostic template)

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
EVIDENCE_DIR="$REPO_ROOT/evidence/kms_audit/$(date +%Y%m%d_%H%M%S)"

mkdir -p "$EVIDENCE_DIR"

echo "🔐 KMS Audit Export"
echo "⚠️  This is a template - configure provider credentials"

# Provider selection
PROVIDER="${KMS_PROVIDER:-aws}"  # aws, azure, gcp, hashicorp-vault

case "$PROVIDER" in
    aws)
        if [ -z "${AWS_ACCESS_KEY_ID:-}" ] || [ -z "${AWS_SECRET_ACCESS_KEY:-}" ]; then
            echo "❌ AWS credentials not set (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY)"
            echo "   Export credentials or configure AWS CLI"
            exit 1
        fi
        
        echo "📊 Exporting AWS KMS audit logs..."
        # AWS KMS CloudTrail events
        aws cloudtrail lookup-events \
            --lookup-attributes AttributeKey=EventName,AttributeValue=GenerateDataKey \
            --start-time "$(date -u -d '30 days ago' +%Y-%m-%dT%H:%M:%SZ)" \
            --query 'Events[*].[EventTime,EventName,Resources[0].ResourceName]' \
            --output csv > "$EVIDENCE_DIR/kms_events.csv" || {
            echo "⚠️  CloudTrail query failed - check AWS permissions"
        }
        ;;
        
    azure)
        if [ -z "${AZURE_CLIENT_ID:-}" ] || [ -z "${AZURE_CLIENT_SECRET:-}" ]; then
            echo "❌ Azure credentials not set"
            echo "   Set: AZURE_CLIENT_ID, AZURE_CLIENT_SECRET, AZURE_TENANT_ID"
            exit 1
        fi
        
        echo "📊 Exporting Azure Key Vault audit logs..."
        # Azure Key Vault logs via Azure CLI
        az keyvault secret list --vault-name "${AZURE_KEY_VAULT_NAME}" \
            --query "[].{name:name, updated:attributes.updated}" \
            --output table > "$EVIDENCE_DIR/kms_events.csv" || {
            echo "⚠️  Azure Key Vault query failed"
        }
        ;;
        
    gcp)
        if [ -z "${GOOGLE_APPLICATION_CREDENTIALS:-}" ]; then
            echo "❌ GCP credentials not set"
            echo "   Set: GOOGLE_APPLICATION_CREDENTIALS"
            exit 1
        fi
        
        echo "📊 Exporting GCP KMS audit logs..."
        # GCP Cloud KMS audit logs
        gcloud logging read "resource.type=cloudkms.googleapis.com/KeyRing" \
            --limit 1000 \
            --format csv > "$EVIDENCE_DIR/kms_events.csv" || {
            echo "⚠️  GCP KMS query failed"
        }
        ;;
        
    hashicorp-vault)
        if [ -z "${VAULT_ADDR:-}" ] || [ -z "${VAULT_TOKEN:-}" ]; then
            echo "❌ HashiCorp Vault credentials not set"
            echo "   Set: VAULT_ADDR, VAULT_TOKEN"
            exit 1
        fi
        
        echo "📊 Exporting HashiCorp Vault audit logs..."
        # Vault audit log export (requires audit device configured)
        vault audit list > "$EVIDENCE_DIR/vault_audit_devices.txt" || {
            echo "⚠️  Vault audit query failed"
        }
        ;;
        
    *)
        echo "⚠️  Unknown provider: $PROVIDER"
        echo "   Supported: aws, azure, gcp, hashicorp-vault"
        exit 1
        ;;
esac

# Generate summary
cat > "$EVIDENCE_DIR/README.md" <<EOF
# KMS Audit Export

**Provider:** $PROVIDER  
**Date:** $(date -u +"%Y-%m-%dT%H:%M:%SZ")

## Environment Variables Required

See script for provider-specific credentials.

## Files Generated

- \`kms_events.csv\`: KMS access/rotation events
- \`README.md\`: This file

## Usage

1. Set provider-specific environment variables
2. Run: \`bash scripts/kms_audit_export.sh\`
3. Review exported events for compliance/audit
EOF

echo "✅ KMS audit export complete"
echo "📁 Files: $EVIDENCE_DIR"

