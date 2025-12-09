#!/bin/bash

# Native Dependency Cross-Build Script
# Builds native Node.js modules for target architecture

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
TARGET_ARCH="${1:-arm64}"

echo "Building native dependencies for architecture: $TARGET_ARCH"

cd "$PROJECT_ROOT/backend"

# Check if running in CI
if [ -n "$CI" ] || [ -n "$GITHUB_ACTIONS" ]; then
  echo "Running in CI environment"
  
  # Use Docker with QEMU for cross-compilation
  docker run --rm \
    -v "$PROJECT_ROOT:/workspace" \
    -w /workspace/backend \
    --platform linux/$TARGET_ARCH \
    node:20-slim \
    sh -c "
      apt-get update && \
      apt-get install -y python3 make g++ && \
      npm rebuild better-sqlite3 --target_arch=$TARGET_ARCH
    "
else
  # Check current architecture
  CURRENT_ARCH=$(node -p "process.arch")
  
  if [ "$CURRENT_ARCH" = "$TARGET_ARCH" ] || [ "$CURRENT_ARCH" = "arm64" ]; then
    echo "Building natively on $CURRENT_ARCH"
    npm rebuild better-sqlite3
  else
    echo "Cross-compiling from $CURRENT_ARCH to $TARGET_ARCH"
    echo "Using Docker for cross-compilation..."
    
    docker run --rm \
      -v "$PROJECT_ROOT:/workspace" \
      -w /workspace/backend \
      --platform linux/$TARGET_ARCH \
      node:20-slim \
      sh -c "
        apt-get update && \
        apt-get install -y python3 make g++ && \
        npm rebuild better-sqlite3 --target_arch=$TARGET_ARCH
      "
  fi
fi

echo "✓ Native dependencies built successfully"

