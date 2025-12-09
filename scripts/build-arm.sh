#!/bin/bash

# ARM64 Cross-Compilation Build Script
# Builds Local Cloud in a Box for ARM64 targets (Raspberry Pi / edge appliances)

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ARTIFACTS_DIR="$PROJECT_ROOT/artifacts/arm64"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}=== ARM64 Cross-Compilation Build ===${NC}"
echo ""

# Parse arguments
PLATFORM="${1:-linux}"
CLEAN="${2:-false}"

# Ensure artifacts directory exists
mkdir -p "$ARTIFACTS_DIR"

# Function to check if running in CI
is_ci() {
  [ -n "$CI" ] || [ -n "$GITHUB_ACTIONS" ]
}

# Function to setup cross-compilation environment
setup_cross_env() {
  echo -e "${YELLOW}Setting up cross-compilation environment...${NC}"
  
  if is_ci; then
    # In CI, use QEMU for emulation
    echo "Running in CI environment, setting up QEMU..."
    
    # Install QEMU if not present
    if ! command -v qemu-aarch64 &> /dev/null; then
      echo "Installing QEMU for ARM64 emulation..."
      sudo apt-get update
      sudo apt-get install -y qemu-user-static binfmt-support
    fi
    
    # Register ARM64 binary format
    docker run --rm --privileged multiarch/qemu-user-static --reset -p yes
  else
    # On local machine, check for native ARM or use Docker
    if [ "$(uname -m)" != "aarch64" ] && [ "$(uname -m)" != "arm64" ]; then
      echo "Cross-compiling from $(uname -m) to ARM64"
      echo "Using Docker for cross-compilation..."
    fi
  fi
}

# Function to build native dependencies for ARM64
build_native_deps() {
  echo -e "${YELLOW}Building native dependencies for ARM64...${NC}"
  
  cd "$PROJECT_ROOT/backend"
  
  # Build better-sqlite3 for ARM64
  if [ -d "node_modules/better-sqlite3" ]; then
    echo "Building better-sqlite3 for ARM64..."
    
    if is_ci; then
      # In CI, use Docker with QEMU
      docker run --rm \
        -v "$PROJECT_ROOT:/workspace" \
        -w /workspace/backend \
        --platform linux/arm64 \
        node:20-slim \
        sh -c "npm rebuild better-sqlite3 --target_arch=arm64"
    else
      # On local, try native rebuild or use Docker
      if [ "$(uname -m)" = "aarch64" ] || [ "$(uname -m)" = "arm64" ]; then
        npm rebuild better-sqlite3
      else
        docker run --rm \
          -v "$PROJECT_ROOT:/workspace" \
          -w /workspace/backend \
          --platform linux/arm64 \
          node:20-slim \
          sh -c "npm rebuild better-sqlite3 --target_arch=arm64"
      fi
    fi
  fi
  
  cd "$PROJECT_ROOT"
}

# Function to build Electron app for ARM64
build_electron_arm64() {
  echo -e "${YELLOW}Building Electron app for ARM64 ($PLATFORM)...${NC}"
  
  cd "$PROJECT_ROOT"
  
  # Build frontend first
  echo "Building frontend..."
  cd frontend
  npm install
  npm run build
  cd ..
  
  # Build Electron app
  cd electron-app
  
  # Install dependencies if needed
  if [ ! -d "node_modules" ] || [ "$CLEAN" = "true" ]; then
    echo "Installing Electron dependencies..."
    npm install
  fi
  
  # Build for ARM64
  case "$PLATFORM" in
    mac)
      echo "Building for macOS ARM64..."
      npm run build:arm64:mac
      ;;
    win)
      echo "Building for Windows ARM64..."
      npm run build:arm64:win
      ;;
    linux)
      echo "Building for Linux ARM64..."
      npm run build:arm64:linux
      ;;
    *)
      echo "Building for Linux ARM64 (default)..."
      npm run build:arm64:linux
      ;;
  esac
  
  cd ..
}

# Function to copy artifacts
copy_artifacts() {
  echo -e "${YELLOW}Copying artifacts to $ARTIFACTS_DIR...${NC}"
  
  # Find and copy ARM64 artifacts
  find electron-app/dist -name "*arm64*" -o -name "*arm64*" 2>/dev/null | while read -r artifact; do
    if [ -f "$artifact" ]; then
      filename=$(basename "$artifact")
      cp "$artifact" "$ARTIFACTS_DIR/"
      echo "  Copied: $filename"
    fi
  done
  
  # Also look for AppImage or tar.gz files
  find electron-app/dist -name "*.AppImage" -o -name "*.tar.gz" 2>/dev/null | while read -r artifact; do
    if [ -f "$artifact" ]; then
      # Check if it's ARM64 (by checking file command or name)
      if file "$artifact" | grep -q "ARM\|aarch64\|arm64" || echo "$artifact" | grep -q "arm64\|aarch64"; then
        filename=$(basename "$artifact")
        cp "$artifact" "$ARTIFACTS_DIR/"
        echo "  Copied: $filename"
      fi
    fi
  done
  
  # Create manifest
  create_manifest
}

# Function to create manifest
create_manifest() {
  echo -e "${YELLOW}Creating artifact manifest...${NC}"
  
  manifest_file="$ARTIFACTS_DIR/manifest.json"
  
  cat > "$manifest_file" << EOF
{
  "platform": "$PLATFORM",
  "architecture": "arm64",
  "buildDate": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")",
  "version": "$(node -p "require('./package.json').version")",
  "artifacts": [
$(find "$ARTIFACTS_DIR" -type f ! -name "manifest.json" -exec basename {} \; | sed 's/^/    "/;s/$/",/' | sed '$s/,$//')
  ]
}
EOF
  
  echo "  Created manifest: manifest.json"
}

# Function to verify artifacts
verify_artifacts() {
  echo -e "${YELLOW}Verifying ARM64 artifacts...${NC}"
  
  found_artifact=false
  
  for artifact in "$ARTIFACTS_DIR"/*; do
    if [ -f "$artifact" ] && [ "$(basename "$artifact")" != "manifest.json" ]; then
      found_artifact=true
      filename=$(basename "$artifact")
      
      # Check file type
      if command -v file &> /dev/null; then
        file_info=$(file "$artifact")
        echo "  $filename: $file_info"
        
        # Verify it's ARM64
        if echo "$file_info" | grep -q "ARM\|aarch64\|arm64"; then
          echo -e "    ${GREEN}✓ ARM64 architecture confirmed${NC}"
        else
          echo -e "    ${YELLOW}⚠ Architecture not clearly identified as ARM64${NC}"
        fi
      else
        echo "  $filename: (file command not available)"
      fi
    fi
  done
  
  if [ "$found_artifact" = "false" ]; then
    echo -e "${RED}✗ No artifacts found!${NC}"
    return 1
  fi
  
  return 0
}

# Main execution
main() {
  echo "Platform: $PLATFORM"
  echo "Clean build: $CLEAN"
  echo ""
  
  # Setup cross-compilation environment
  setup_cross_env
  
  # Build native dependencies
  build_native_deps
  
  # Build Electron app
  build_electron_arm64
  
  # Copy artifacts
  copy_artifacts
  
  # Verify artifacts
  if verify_artifacts; then
    echo ""
    echo -e "${GREEN}✓ ARM64 build completed successfully!${NC}"
    echo "Artifacts available in: $ARTIFACTS_DIR"
    ls -lh "$ARTIFACTS_DIR"
    return 0
  else
    echo ""
    echo -e "${RED}✗ ARM64 build completed with warnings${NC}"
    return 1
  fi
}

# Run main function
main "$@"

