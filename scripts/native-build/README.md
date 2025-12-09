# Native Dependency Cross-Build Guide

This guide explains how to cross-compile native Node.js dependencies (like `better-sqlite3`) for ARM64 targets.

## Overview

Native Node.js modules need to be compiled for the target architecture. When building for ARM64 on an x86_64 machine, we need to cross-compile these dependencies.

## Native Dependencies

The following native dependencies require cross-compilation:

- **better-sqlite3** - SQLite database bindings

## Methods

### Method 1: Docker with QEMU (Recommended for CI)

Use Docker with QEMU emulation to build native modules for ARM64:

```bash
# Build better-sqlite3 for ARM64
docker run --rm \
  -v $(pwd):/workspace \
  -w /workspace/backend \
  --platform linux/arm64 \
  node:20-slim \
  sh -c "npm rebuild better-sqlite3 --target_arch=arm64"
```

### Method 2: Native ARM64 Build

If you have access to an ARM64 machine (Raspberry Pi, ARM server):

```bash
cd backend
npm rebuild better-sqlite3
```

### Method 3: Cross-Compilation Toolchain

For advanced setups, use a cross-compilation toolchain:

```bash
# Install cross-compilation tools
sudo apt-get install gcc-aarch64-linux-gnu g++-aarch64-linux-gnu

# Set environment variables
export CC=aarch64-linux-gnu-gcc
export CXX=aarch64-linux-gnu-g++
export AR=aarch64-linux-gnu-ar
export STRIP=aarch64-linux-gnu-strip

# Rebuild native modules
cd backend
npm rebuild better-sqlite3 --target_arch=arm64
```

## Automated Build Script

Use the provided build script:

```bash
./scripts/native-build/build-native-deps.sh arm64
```

## CI/CD Integration

For GitHub Actions, use the provided workflow that sets up QEMU:

```yaml
- name: Setup QEMU
  uses: docker/setup-qemu-action@v2
  with:
    platforms: arm64

- name: Build native dependencies
  run: ./scripts/native-build/build-native-deps.sh arm64
```

## Troubleshooting

### Issue: Module not found for ARM64

**Solution**: Ensure you're using the correct Node.js version and architecture:

```bash
node -p "process.arch"  # Should show 'arm64' in target environment
npm config set target_arch arm64
npm rebuild better-sqlite3
```

### Issue: QEMU emulation too slow

**Solution**: Use native ARM64 build or pre-built binaries:

```bash
# Use pre-built binaries if available
npm install better-sqlite3 --target_arch=arm64 --target_platform=linux
```

### Issue: Build fails with linker errors

**Solution**: Install ARM64 cross-compilation toolchain:

```bash
sudo apt-get install gcc-aarch64-linux-gnu g++-aarch64-linux-gnu libc6-dev-arm64-cross
```

## Verification

After building, verify the native module:

```bash
# Check module architecture
file backend/node_modules/better-sqlite3/build/Release/better_sqlite3.node

# Should show: ELF 64-bit LSB shared object, ARM aarch64
```

## Pre-built Binaries

Some packages provide pre-built binaries. Check if your package supports this:

```bash
npm install better-sqlite3 --target_arch=arm64 --target_platform=linux
```

## Best Practices

1. **Use Docker for CI**: Ensures consistent build environment
2. **Cache node_modules**: Rebuild only when dependencies change
3. **Test on target**: Always test on actual ARM64 hardware
4. **Version pinning**: Pin native dependency versions for reproducibility

## Additional Resources

- [Node.js Cross-Compilation Guide](https://nodejs.org/api/process.html#processarch)
- [better-sqlite3 Build Instructions](https://github.com/WiseLibs/better-sqlite3/wiki/Building)
- [Docker Multi-Arch Builds](https://docs.docker.com/build/building/multi-platform/)

