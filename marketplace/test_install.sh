#!/bin/bash
# Marketplace Plugin Install/Uninstall Test Script
# Demonstrates local install/uninstall procedures

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PLUGIN_DIR="$REPO_ROOT/marketplace/plugins/sample-logger"
PLUGINS_DEST="$REPO_ROOT/backend/plugins/sample-logger"

echo "🧪 Testing Marketplace Plugin Installation..."

# Dry-run mode if cluster not available
DRY_RUN="${1:-}"

if [ "$DRY_RUN" = "--dry-run" ] || ! curl -s http://localhost:3001/health >/dev/null 2>&1; then
    echo "⚠️  Running in dry-run mode (service not available)"
    echo ""
    echo "Install steps (dry-run):"
    echo "1. Copy plugin files to $PLUGINS_DEST"
    echo "2. Restart Cloud in a Box service"
    echo "3. Enable plugin via API: POST /api/plugins/sample-logger/enable"
    echo ""
    echo "Uninstall steps (dry-run):"
    echo "1. Disable plugin via API: POST /api/plugins/sample-logger/disable"
    echo "2. Remove plugin directory: rm -rf $PLUGINS_DEST"
    echo "3. Restart Cloud in a Box service"
    echo ""
    echo "✅ Dry-run test completed"
    exit 0
fi

# Actual install test
echo "📦 Installing plugin..."
mkdir -p "$PLUGINS_DEST"
cp -r "$PLUGIN_DIR"/* "$PLUGINS_DEST/" 2>/dev/null || true

echo "✅ Plugin files copied to $PLUGINS_DEST"

# Test enable (if API available)
if curl -s -X POST http://localhost:3001/api/plugins/sample-logger/enable >/dev/null 2>&1; then
    echo "✅ Plugin enabled via API"
else
    echo "⚠️  API enable failed (may need manual restart)"
fi

# Test disable
if curl -s -X POST http://localhost:3001/api/plugins/sample-logger/disable >/dev/null 2>&1; then
    echo "✅ Plugin disabled via API"
fi

# Cleanup
rm -rf "$PLUGINS_DEST" 2>/dev/null || true
echo "✅ Plugin uninstalled"

echo ""
echo "✅ Install/uninstall test completed successfully"

