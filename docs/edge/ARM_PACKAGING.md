# ARM64 Packaging Guide

This guide explains how to build and package Local Cloud in a Box for ARM64 targets, including Raspberry Pi and other edge appliances.

## Overview

ARM64 (aarch64) packaging enables Local Cloud to run on:
- Raspberry Pi 4 and newer
- ARM-based edge appliances
- ARM64 servers
- Apple Silicon (M1/M2) - already supported via macOS builds

## Prerequisites

### Required Tools

- **Node.js 20+** - For building Electron app
- **Docker** - For cross-compilation (if not on ARM64)
- **QEMU** - For ARM64 emulation in CI
- **Build tools** - make, g++, python3

### System Requirements

- **Linux/macOS** - For building
- **8GB+ RAM** - For cross-compilation
- **10GB+ disk space** - For build artifacts

## Quick Start

### Build for Linux ARM64

```bash
# Build ARM64 Linux AppImage
./scripts/build-arm.sh linux

# Artifacts will be in: artifacts/arm64/
```

### Build for macOS ARM64

```bash
# Build ARM64 macOS (Apple Silicon)
./scripts/build-arm.sh mac
```

### Build for Windows ARM64

```bash
# Build ARM64 Windows
./scripts/build-arm.sh win
```

## Step-by-Step Build Process

### 1. Setup Environment

```bash
# Clone repository
git clone <repo-url>
cd "Cloud in a Box"

# Install dependencies
cd frontend && npm install && cd ..
cd backend && npm install && cd ..
cd electron-app && npm install && cd ..
```

### 2. Build Native Dependencies

Native dependencies like `better-sqlite3` need to be compiled for ARM64:

```bash
# Using automated script
./scripts/native-build/build-native-deps.sh arm64

# Or manually with Docker
cd backend
docker run --rm \
  -v $(pwd):/workspace \
  -w /workspace \
  --platform linux/arm64 \
  node:20-slim \
  sh -c "apt-get update && apt-get install -y python3 make g++ && npm rebuild better-sqlite3 --target_arch=arm64"
```

### 3. Build Frontend

```bash
cd frontend
npm run build
cd ..
```

### 4. Build Electron App

```bash
cd electron-app

# Linux ARM64
npm run build:arm64:linux

# macOS ARM64
npm run build:arm64:mac

# Windows ARM64
npm run build:arm64:win
```

### 5. Verify Artifacts

```bash
# Check artifacts
ls -lh electron-app/dist/

# Verify ARM64 architecture
file electron-app/dist/*.AppImage
# Should show: ELF 64-bit LSB executable, ARM aarch64
```

## Native Dependency Cross-Build

### Method 1: Docker with QEMU (Recommended)

```bash
docker run --rm \
  -v $(pwd):/workspace \
  -w /workspace/backend \
  --platform linux/arm64 \
  node:20-slim \
  sh -c "
    apt-get update && \
    apt-get install -y python3 make g++ && \
    npm rebuild better-sqlite3 --target_arch=arm64
  "
```

### Method 2: Native ARM64 Build

If you have an ARM64 machine:

```bash
cd backend
npm rebuild better-sqlite3
```

### Method 3: Cross-Compilation Toolchain

```bash
# Install cross-compilation tools
sudo apt-get install gcc-aarch64-linux-gnu g++-aarch64-linux-gnu

# Set environment variables
export CC=aarch64-linux-gnu-gcc
export CXX=aarch64-linux-gnu-g++
export AR=aarch64-linux-gnu-ar
export STRIP=aarch64-linux-gnu-strip

# Rebuild
cd backend
npm rebuild better-sqlite3 --target_arch=arm64
```

## CI/CD Integration

### GitHub Actions

The project includes a CI workflow (`.github/workflows/ci-arm-build.yml`) that:

1. Sets up QEMU for ARM64 emulation
2. Builds native dependencies
3. Builds Electron app for ARM64
4. Creates artifacts and manifest
5. Uploads artifacts

### Manual CI Run

```bash
# Trigger workflow manually
gh workflow run ci-arm-build.yml
```

## Artifact Structure

After building, artifacts are organized as:

```
artifacts/arm64/
├── manifest.json          # Build manifest
├── Local-Cloud-*.AppImage # Linux AppImage (ARM64)
└── Local-Cloud-*.tar.gz  # Linux tarball (ARM64)
```

### Manifest Format

```json
{
  "platform": "linux",
  "architecture": "arm64",
  "buildDate": "2024-01-01T00:00:00Z",
  "version": "1.0.0",
  "commit": "abc123...",
  "artifacts": [
    "Local-Cloud-in-a-Box-1.0.0-arm64.AppImage",
    "Local-Cloud-in-a-Box-1.0.0-arm64.tar.gz"
  ]
}
```

## Platform-Specific Notes

### Linux ARM64

**Target formats:**
- AppImage (portable, no installation)
- tar.gz (archive for manual installation)

**Installation:**

```bash
# AppImage
chmod +x Local-Cloud-in-a-Box-*.AppImage
./Local-Cloud-in-a-Box-*.AppImage

# tar.gz
tar -xzf Local-Cloud-in-a-Box-*.tar.gz
cd Local-Cloud-in-a-Box-*/
./localcloud
```

### macOS ARM64 (Apple Silicon)

**Target formats:**
- DMG (disk image)
- ZIP (archive)

**Installation:**
- Double-click DMG and drag to Applications
- Or extract ZIP and run

### Windows ARM64

**Target formats:**
- NSIS installer
- Portable executable

**Installation:**
- Run NSIS installer
- Or extract portable and run executable

## Troubleshooting

### Issue: Build fails with "Module not found"

**Solution**: Ensure native dependencies are built for ARM64:

```bash
cd backend
npm rebuild better-sqlite3 --target_arch=arm64
```

### Issue: QEMU emulation too slow

**Solution**: Use native ARM64 build or pre-built binaries:

```bash
# Use pre-built binaries if available
npm install better-sqlite3 --target_arch=arm64 --target_platform=linux
```

### Issue: Electron build fails

**Solution**: Check Electron version compatibility:

```bash
cd electron-app
npm install electron@latest
npm run build:arm64:linux
```

### Issue: Artifacts not ARM64

**Solution**: Verify build configuration:

```bash
# Check electron-app/package.json
cat electron-app/package.json | grep -A 5 '"linux"'

# Should include "arch": ["x64", "arm64"]
```

### Issue: Native module architecture mismatch

**Solution**: Rebuild native modules:

```bash
# Remove node_modules
rm -rf backend/node_modules

# Rebuild for ARM64
./scripts/native-build/build-native-deps.sh arm64
```

### Issue: Docker build fails

**Solution**: Ensure QEMU is properly set up:

```bash
# Install QEMU
sudo apt-get install qemu-user-static binfmt-support

# Register ARM64 format
docker run --rm --privileged multiarch/qemu-user-static --reset -p yes
```

## Testing on Target Device

### Raspberry Pi 4

1. **Transfer artifact:**
   ```bash
   scp artifacts/arm64/*.AppImage pi@raspberrypi.local:/home/pi/
   ```

2. **Run on device:**
   ```bash
   ssh pi@raspberrypi.local
   chmod +x Local-Cloud-in-a-Box-*.AppImage
   ./Local-Cloud-in-a-Box-*.AppImage
   ```

3. **Verify:**
   ```bash
   # Check architecture
   file Local-Cloud-in-a-Box-*.AppImage
   # Should show: ARM aarch64
   
   # Check Node.js modules
   unzip -q Local-Cloud-in-a-Box-*.AppImage -d /tmp/app
   file /tmp/app/resources/app.asar.unpacked/backend/node_modules/better-sqlite3/build/Release/better_sqlite3.node
   # Should show: ARM aarch64
   ```

## Performance Considerations

### Build Time

- **Native ARM64 build**: ~5-10 minutes
- **Cross-compilation (Docker)**: ~15-30 minutes
- **CI build**: ~20-40 minutes

### Runtime Performance

- **Raspberry Pi 4**: Good performance, suitable for development
- **Raspberry Pi 5**: Excellent performance
- **ARM64 servers**: Production-ready

## Best Practices

1. **Use CI for builds**: Ensures consistent build environment
2. **Cache dependencies**: Speed up builds with npm cache
3. **Test on target**: Always test on actual ARM64 hardware
4. **Version pinning**: Pin native dependency versions
5. **Pre-built binaries**: Use when available to speed up builds

## Additional Resources

- [Electron Builder ARM64 Guide](https://www.electron.build/configuration/configuration)
- [Node.js Cross-Compilation](https://nodejs.org/api/process.html#processarch)
- [better-sqlite3 Build Guide](https://github.com/WiseLibs/better-sqlite3/wiki/Building)
- [Docker Multi-Arch Builds](https://docs.docker.com/build/building/multi-platform/)

## Support

For issues or questions:
1. Check troubleshooting section
2. Review CI logs for build errors
3. Verify target device compatibility
4. Open an issue with build logs

