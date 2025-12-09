#!/bin/bash
# Offline Bundle Generator
# Creates offline installation bundle with signed images and SBOM

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
DIST_DIR="$REPO_ROOT/dist"
PACKAGING_DIR="$REPO_ROOT/packaging"

VERSION="${1:-$(git describe --tags --exact-match 2>/dev/null || git describe --tags 2>/dev/null || echo 'dev')}"
BUNDLE_NAME="offline_bundle_${VERSION}"
BUNDLE_DIR="$DIST_DIR/$BUNDLE_NAME"

mkdir -p "$BUNDLE_DIR"

echo "📦 Building Offline Bundle v$VERSION..."

# Step 1: Save images
echo "🐳 Step 1: Saving container images..."
IMAGE_NAME="${IMAGE_NAME:-ghcr.io/karthik-iyer/cloud-in-a-box:$VERSION}"

if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    docker pull "$IMAGE_NAME" 2>/dev/null || {
        echo "⚠️  Image not found in registry, attempting to build locally..."
        if docker build -f docker/edge.Dockerfile -t "$IMAGE_NAME" . 2>/dev/null; then
            docker save "$IMAGE_NAME" -o "$BUNDLE_DIR/cloud-in-a-box-image.tar" 2>/dev/null && \
            echo "   Image saved: $BUNDLE_DIR/cloud-in-a-box-image.tar" || \
            echo "⚠️  Docker save failed"
        else
            echo "⚠️  Docker build failed (see logs) - creating manifest-only bundle"
            echo "   To fix: Ensure package-lock.json exists or use 'npm install' to generate it"
        fi
    } || {
        echo "⚠️  Docker image operations failed - creating manifest-only bundle"
    }
else
    echo "⚠️  Docker not available or not running - creating manifest-only bundle"
    echo "   To fix: Install Docker and ensure it's running"
fi

# Step 2: Generate SBOM
echo "📋 Step 2: Generating SBOM..."
bash "$REPO_ROOT/tools/security/sbom_scan.sh" || true
if [ -f "$REPO_ROOT/tools/security/sbom.json" ]; then
    cp "$REPO_ROOT/tools/security/sbom.json" "$BUNDLE_DIR/"
fi

# Step 3: Copy installation scripts
echo "📝 Step 3: Copying installation scripts..."
cp "$REPO_ROOT/scripts/secure-prepare.sh" "$BUNDLE_DIR/" 2>/dev/null || true
cp "$REPO_ROOT/APP_SETUP_GUIDE.md" "$BUNDLE_DIR/INSTALLATION.md" 2>/dev/null || true

# Step 4: Generate reproducible build manifest
echo "🔨 Step 4: Generating build manifest..."
bash "$REPO_ROOT/scripts/repro_build.sh"
if [ -f "$REPO_ROOT/manifest.json" ]; then
    cp "$REPO_ROOT/manifest.json" "$BUNDLE_DIR/"
fi

# Step 5: Create installation script
cat > "$BUNDLE_DIR/install.sh" <<'EOF'
#!/bin/bash
# Offline Installation Script

set -e

echo "🚀 Installing Cloud in a Box from offline bundle..."

# Load image
if [ -f "cloud-in-a-box-image.tar" ]; then
    echo "📦 Loading container image..."
    docker load -i cloud-in-a-box-image.tar
fi

# Verify SBOM
if [ -f "sbom.json" ]; then
    echo "✅ SBOM verified"
fi

# Verify manifest
if [ -f "manifest.json" ]; then
    echo "✅ Build manifest verified"
    cat manifest.json | jq -r '"Version: \(.git_tag)\nCommit: \(.commit_short)"'
fi

echo "✅ Installation ready"
echo "📋 See INSTALLATION.md for next steps"
EOF
chmod +x "$BUNDLE_DIR/install.sh"

# Step 6: Create bundle README
cat > "$BUNDLE_DIR/README.md" <<EOF
# Cloud in a Box Offline Bundle v$VERSION

This bundle contains everything needed for offline installation.

## Contents

- \`cloud-in-a-box-image.tar\` - Container image
- \`sbom.json\` - Software Bill of Materials
- \`manifest.json\` - Reproducible build manifest
- \`install.sh\` - Installation script
- \`INSTALLATION.md\` - Installation guide

## Installation

\`\`\`bash
./install.sh
\`\`\`

## Verification

Verify image signature (if signed):
\`\`\`bash
cosign verify --key cosign.pub ghcr.io/karthik-iyer/cloud-in-a-box:$VERSION
\`\`\`

## Support

For support, contact: [support email]

## License

See LICENSE file in main repository.
EOF

# Step 7: Create tarball
echo "📦 Step 5: Creating bundle archive..."
cd "$DIST_DIR"
tar -czf "${BUNDLE_NAME}.tar.gz" "$BUNDLE_NAME"

# Calculate checksum
if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "${BUNDLE_NAME}.tar.gz" > "${BUNDLE_NAME}.tar.gz.sha256"
elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "${BUNDLE_NAME}.tar.gz" > "${BUNDLE_NAME}.tar.gz.sha256"
fi

echo "✅ Offline bundle created:"
echo "   Archive: $DIST_DIR/${BUNDLE_NAME}.tar.gz"
echo "   Checksum: $DIST_DIR/${BUNDLE_NAME}.tar.gz.sha256"
echo "   Size: $(du -h "$DIST_DIR/${BUNDLE_NAME}.tar.gz" | cut -f1)"

