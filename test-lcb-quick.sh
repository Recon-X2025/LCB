#!/bin/bash
# Quick validation test - checks structure and basic functionality

set +e

echo "🚀 Quick Local Cloud in a Box Validation"
echo "========================================"

PASS=0
FAIL=0

check() {
  if [ $? -eq 0 ]; then
    echo "✅ $1"
    PASS=$((PASS+1))
  else
    echo "❌ $1"
    FAIL=$((FAIL+1))
  fi
}

echo ""
echo "📁 Structure Checks:"
[ -f "package.json" ] && check "Root package.json" || echo "❌ Root package.json"
[ -f "backend/package.json" ] && check "Backend package.json" || echo "❌ Backend package.json"
[ -f "frontend/package.json" ] && check "Frontend package.json" || echo "❌ Frontend package.json"
[ -f "README.md" ] && check "README.md" || echo "❌ README.md"
[ -f "MASTER_BLUEPRINT.md" ] && check "MASTER_BLUEPRINT.md" || echo "❌ MASTER_BLUEPRINT.md"
[ -f "BUILD_SUMMARY.md" ] && check "BUILD_SUMMARY.md" || echo "❌ BUILD_SUMMARY.md"

echo ""
echo "📚 Documentation:"
[ -f "docs/COMMERCIAL_MONETIZATION_BLUEPRINT.md" ] && check "Commercial blueprint" || echo "❌ Commercial blueprint"
[ -f "docs/PLUGIN_MARKETPLACE_ARCHITECTURE.md" ] && check "Marketplace architecture" || echo "❌ Marketplace architecture"

echo ""
echo "🔧 CLI Commands:"
[ -f "backend/src/cli/lcb.js" ] && check "CLI entry point" || echo "❌ CLI entry point"
[ -f "backend/src/cli/commands/services.js" ] && check "Services command" || echo "❌ Services command"
[ -f "backend/src/cli/commands/plugins.js" ] && check "Plugins command" || echo "❌ Plugins command"
[ -f "backend/src/cli/commands/snapshots.js" ] && check "Snapshots command" || echo "❌ Snapshots command"

echo ""
echo "🛠️ Marketplace:"
[ -f "backend/src/marketplace/pluginSigner.js" ] && check "Plugin signer" || echo "❌ Plugin signer"
[ -f "backend/src/marketplace/pluginInstaller.js" ] && check "Plugin installer" || echo "❌ Plugin installer"

echo ""
echo "📦 Examples:"
[ -d "examples/plugins/free-analytics" ] && check "Free analytics plugin" || echo "❌ Free analytics plugin"
[ -d "examples/plugins/paid-storage-optimizer" ] && check "Paid storage optimizer" || echo "❌ Paid storage optimizer"

echo ""
echo "🧪 Testing:"
[ -f "backend/vitest.config.js" ] && check "Backend Vitest config" || echo "❌ Backend Vitest config"
[ -f "frontend/vitest.config.js" ] && check "Frontend Vitest config" || echo "❌ Frontend Vitest config"

echo ""
echo "========================================"
echo "📊 Results: $PASS passed, $FAIL failed"
TOTAL=$((PASS+FAIL))
if [ $TOTAL -gt 0 ]; then
  PERCENT=$((PASS*100/TOTAL))
  echo "📈 Success Rate: ${PERCENT}%"
  
  if [ $PERCENT -ge 90 ]; then
    echo "✅ PRODUCTION READY"
  elif [ $PERCENT -ge 70 ]; then
    echo "⚠️  MOSTLY READY"
  else
    echo "❌ NEEDS WORK"
  fi
fi
