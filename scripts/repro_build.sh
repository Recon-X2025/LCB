#!/bin/bash
# Reproducible Build Script
# Creates deterministic build manifest with all artifact checksums

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
OUTPUT_FILE="${REPO_ROOT}/manifest.json"

echo "🔨 Generating Reproducible Build Manifest..."

# Get git information
GIT_TAG=$(git describe --tags --exact-match 2>/dev/null || git describe --tags 2>/dev/null || echo "dev")
COMMIT_HASH=$(git rev-parse HEAD)
COMMIT_SHORT=$(git rev-parse --short HEAD)
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

# Initialize manifest
MANIFEST_TMP=$(mktemp)
cat > "$MANIFEST_TMP" <<EOF
{
  "git_tag": "$GIT_TAG",
  "commit_hash": "$COMMIT_HASH",
  "commit_short": "$COMMIT_SHORT",
  "timestamp": "$TIMESTAMP",
  "artifact_hashes": {},
  "sbom_checksum": "",
  "build_info": {
    "node_version": "$(node --version 2>/dev/null || echo 'N/A')",
    "pnpm_version": "$(pnpm --version 2>/dev/null || echo 'N/A')",
    "python_version": "$(python3 --version 2>/dev/null || echo 'N/A')",
    "platform": "$(uname -s)",
    "arch": "$(uname -m)"
  }
}
EOF

# Function to compute SHA256 hash
hash_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | cut -d' ' -f1
  else
    echo "ERROR: No hash tool available"
    exit 1
  fi
}

# Collect artifact hashes
cd "$REPO_ROOT"
ARTIFACTS=()

# Backend artifacts
if [ -d "backend" ]; then
  cd backend
  if [ -f "package.json" ]; then
    ARTIFACTS+=("backend/package.json")
  fi
  if [ -f "pnpm-lock.yaml" ]; then
    ARTIFACTS+=("backend/pnpm-lock.yaml")
  fi
  cd ..
fi

# Frontend artifacts
if [ -d "frontend" ]; then
  cd frontend
  if [ -f "package.json" ]; then
    ARTIFACTS+=("frontend/package.json")
  fi
  if [ -f "dist" ]; then
    find frontend/dist -type f | while read -r file; do
      ARTIFACTS+=("$file")
    done
  fi
  cd ..
fi

# Root artifacts
if [ -f "package.json" ]; then
  ARTIFACTS+=("package.json")
fi
if [ -f "pnpm-lock.yaml" ]; then
  ARTIFACTS+=("pnpm-lock.yaml")
fi
if [ -f "pnpm-workspace.yaml" ]; then
  ARTIFACTS+=("pnpm-workspace.yaml")
fi

# Docker image if built
if [ -f "docker/edge.Dockerfile" ]; then
  ARTIFACTS+=("docker/edge.Dockerfile")
fi

# Build artifact hashes JSON
ARTIFACT_HASHES="{}"
for artifact in "${ARTIFACTS[@]}"; do
  if [ -f "$REPO_ROOT/$artifact" ]; then
    HASH=$(hash_file "$REPO_ROOT/$artifact")
    ARTIFACT_HASHES=$(echo "$ARTIFACT_HASHES" | jq --arg path "$artifact" --arg hash "$HASH" '. + {($path): $hash}')
  fi
done

# SBOM checksum (if exists)
SBOM_CHECKSUM=""
if [ -f "$REPO_ROOT/tools/security/sbom.json" ]; then
  SBOM_CHECKSUM=$(hash_file "$REPO_ROOT/tools/security/sbom.json")
fi

# Generate final manifest
jq \
  --argjson artifacts "$ARTIFACT_HASHES" \
  --arg sbom_checksum "$SBOM_CHECKSUM" \
  '.artifact_hashes = $artifacts | .sbom_checksum = $sbom_checksum' \
  "$MANIFEST_TMP" > "$OUTPUT_FILE"

rm "$MANIFEST_TMP"

echo "✅ Reproducible build manifest generated: $OUTPUT_FILE"
echo "📋 Manifest Summary:"
jq -r '"Tag: \(.git_tag)\nCommit: \(.commit_short)\nArtifacts: \(.artifact_hashes | length)\nSBOM: \(if .sbom_checksum != "" then "present" else "missing" end)"' "$OUTPUT_FILE"

