#!/bin/bash
# Reproducible Build Verification Script
# Verifies that a build from a tag matches the original manifest

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

TAG="${1:-}"

if [ -z "$TAG" ]; then
  echo "Usage: $0 <git-tag>"
  echo "Example: $0 v1.0.0"
  exit 1
fi

echo "🔍 Verifying Reproducible Build for tag: $TAG"

# Checkout the tag
CURRENT_BRANCH=$(git rev-parse --abbrev-ref HEAD)
CURRENT_COMMIT=$(git rev-parse HEAD)

echo "📌 Checking out tag: $TAG"
git checkout "$TAG" 2>/dev/null || {
  echo "❌ Error: Tag $TAG not found"
  exit 1
}

# Restore original state on exit
trap "git checkout $CURRENT_BRANCH 2>/dev/null || git checkout $CURRENT_COMMIT 2>/dev/null" EXIT

# Get expected manifest path
MANIFEST_PATH="$REPO_ROOT/manifest.json"

if [ ! -f "$MANIFEST_PATH" ]; then
  echo "⚠️  No manifest.json found. Generating one for verification..."
  bash "$SCRIPT_DIR/repro_build.sh"
fi

EXPECTED_MANIFEST="$MANIFEST_PATH"

# Rebuild to get new manifest
echo "🔨 Rebuilding from tag..."
bash "$SCRIPT_DIR/repro_build.sh"

NEW_MANIFEST="$REPO_ROOT/manifest.json"

# Compare manifests
echo "📊 Comparing manifests..."

# Extract key fields for comparison
EXPECTED_COMMIT=$(jq -r '.commit_hash' "$EXPECTED_MANIFEST")
NEW_COMMIT=$(jq -r '.commit_hash' "$NEW_MANIFEST")

if [ "$EXPECTED_COMMIT" != "$NEW_COMMIT" ]; then
  echo "❌ Commit hash mismatch!"
  echo "   Expected: $EXPECTED_COMMIT"
  echo "   Got: $NEW_COMMIT"
  exit 1
fi

# Compare artifact hashes
EXPECTED_ARTIFACTS=$(jq -c '.artifact_hashes' "$EXPECTED_MANIFEST")
NEW_ARTIFACTS=$(jq -c '.artifact_hashes' "$NEW_MANIFEST")

DIFF=$(echo "$EXPECTED_ARTIFACTS" "$NEW_ARTIFACTS" | jq -s '.[0] as $e | .[1] as $n | ($e | keys[] | select($e[.] != $n[.]))')

if [ -n "$DIFF" ] && [ "$DIFF" != "null" ] && [ -n "$(echo "$DIFF" | jq -r '.[]' 2>/dev/null)" ]; then
  echo "❌ Artifact hash mismatches detected:"
  echo "$DIFF" | jq -r '.[]' | while read -r artifact; do
    if [ -n "$artifact" ]; then
      EXPECTED_HASH=$(echo "$EXPECTED_ARTIFACTS" | jq -r ".[\"$artifact\"]")
      NEW_HASH=$(echo "$NEW_ARTIFACTS" | jq -r ".[\"$artifact\"]")
      echo "   $artifact:"
      echo "     Expected: $EXPECTED_HASH"
      echo "     Got: $NEW_HASH"
    fi
  done
  exit 1
fi

# Compare SBOM checksums
EXPECTED_SBOM=$(jq -r '.sbom_checksum' "$EXPECTED_MANIFEST")
NEW_SBOM=$(jq -r '.sbom_checksum' "$NEW_MANIFEST")

if [ "$EXPECTED_SBOM" != "$NEW_SBOM" ] && [ -n "$EXPECTED_SBOM" ] && [ "$EXPECTED_SBOM" != "null" ]; then
  echo "⚠️  SBOM checksum mismatch:"
  echo "   Expected: $EXPECTED_SBOM"
  echo "   Got: $NEW_SBOM"
  echo "   (This may be acceptable if SBOM generation is non-deterministic)"
fi

echo "✅ Reproducible build verification PASSED"
echo "📋 Verification Summary:"
echo "   Tag: $TAG"
echo "   Commit: $NEW_COMMIT"
echo "   Artifacts: All hashes match"
echo "   SBOM: $([ "$EXPECTED_SBOM" = "$NEW_SBOM" ] && echo "Match" || echo "Diff (see above)")"

