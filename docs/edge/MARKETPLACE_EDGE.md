# Edge Marketplace - Offline Plugin Bundles

## Overview

Edge Marketplace enables offline installation of plugins using signed `.lcpkg` bundles. This is essential for edge deployments where network connectivity may be limited or unreliable.

## Features

- **Offline Installation**: Install plugins without network connectivity
- **Signed Bundles**: Cryptographic signature verification for security
- **Edge Compatibility**: Metadata for edge environment compatibility
- **Permission Gating**: Permission validation during installation
- **Bundle Format**: Standardized `.lcpkg` format

## Bundle Format (.lcpkg)

### Structure

```
plugin-name.lcpkg
├── manifest.json      # Plugin manifest
├── signature.json     # Cryptographic signature (optional)
├── metadata.json      # Bundle metadata
└── [plugin files]     # Plugin code and resources
```

### Manifest Schema

The plugin manifest includes standard fields plus edge-specific metadata:

```json
{
  "id": "com.example.myplugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "description": "Plugin description",
  "edgeCompatibility": {
    "minMemory": 1073741824,
    "minCpu": 1,
    "requiredFeatures": ["storage", "network"],
    "reason": "Optional compatibility note"
  },
  "permissions": {
    "kv": ["namespace1"],
    "storage": ["bucket1"],
    "http": ["routes"]
  }
}
```

### Edge Compatibility Metadata

The `edgeCompatibility` field specifies requirements for edge environments:

- **minMemory**: Minimum memory in bytes
- **minCpu**: Minimum CPU cores
- **requiredFeatures**: Array of required features
- **reason**: Optional compatibility note

### Signature Format

```json
{
  "algorithm": "SHA256",
  "signature": "hex-encoded-signature",
  "publicKey": "PEM-encoded-public-key",
  "signedAt": "2024-01-01T00:00:00.000Z"
}
```

## Installation

### CLI Command

```bash
# Install from bundle
localcloud plugin install-bundle plugin.lcpkg

# Skip signature verification (not recommended)
localcloud plugin install-bundle plugin.lcpkg --skip-signature

# Allow unsigned bundles
localcloud plugin install-bundle plugin.lcpkg --allow-unsigned
```

### Programmatic Usage

```javascript
import { getBundleInstaller } from './src/plugins/BundleInstaller.js';

const installer = getBundleInstaller();
await installer.initialize();

const result = await installer.installFromBundle('plugin.lcpkg', {
  skipSignatureVerification: false,
  allowUnsigned: false
});

console.log('Plugin installed:', result.pluginId);
```

## Bundle Creation

### Creating Signed Bundles

```javascript
import { getBundleInstaller } from './src/plugins/BundleInstaller.js';
import crypto from 'crypto';

const installer = getBundleInstaller();
await installer.initialize();

// Generate key pair
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

// Create bundle
const result = await installer.createBundle(
  './plugin-directory',
  './plugin.lcpkg',
  {
    privateKey,
    algorithm: 'SHA256'
  }
);
```

## Security

### Signature Verification

1. **Extract Signature**: Read `signature.json` from bundle
2. **Verify Format**: Validate signature structure
3. **Create Hash**: Hash manifest + metadata
4. **Verify Signature**: Use public key to verify signature

### Permission Validation

Permissions are validated during installation:

- **Allowed Permissions**: Predefined list of allowed permissions
- **Permission Format**: `category:resource` or object format
- **Rejection**: Invalid permissions cause installation to fail

### Edge Compatibility Checks

Before installation, the system checks:

1. **Memory**: Available memory >= minMemory
2. **CPU**: Available CPU cores >= minCpu
3. **Features**: Required features are available

## Manifest Updates

### Adding Edge Compatibility

Update your plugin manifest to include edge compatibility:

```json
{
  "id": "com.example.myplugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "edgeCompatibility": {
    "minMemory": 512000000,
    "minCpu": 1,
    "requiredFeatures": []
  }
}
```

### Permission Declaration

Declare all required permissions:

```json
{
  "permissions": {
    "kv": ["my-namespace"],
    "storage": ["my-bucket"],
    "http": ["routes"]
  }
}
```

## Workflow

### Offline Installation Workflow

1. **Bundle Creation** (Online):
   - Package plugin files
   - Generate manifest
   - Sign bundle
   - Create `.lcpkg` file

2. **Bundle Distribution** (Offline):
   - Transfer bundle to edge device
   - Via USB, SD card, or other offline method

3. **Bundle Installation** (Offline):
   - Run `localcloud plugin install-bundle plugin.lcpkg`
   - System verifies signature
   - System checks edge compatibility
   - System validates permissions
   - Plugin installed

4. **Plugin Activation** (Offline):
   - Plugin starts disabled
   - Enable via CLI or API
   - Plugin becomes active

## Permission Gating

### Permission Types

- **kv**: Key-value namespaces
- **storage**: Storage buckets
- **http**: HTTP routes
- **events**: Event publishing/subscribing
- **secrets**: Secret access
- **compute**: Function execution
- **network**: Network requests
- **crypto**: Cryptographic operations

### Permission Validation

During installation:

1. Extract permissions from manifest
2. Validate against allowed permissions list
3. Reject installation if invalid permissions found
4. Store permissions for runtime enforcement

## Edge Compatibility

### Compatibility Checks

The system automatically checks:

- **Memory Requirements**: Available system memory
- **CPU Requirements**: Available CPU cores
- **Feature Requirements**: Required system features

### Compatibility Failures

If compatibility checks fail:

- Installation is rejected
- Error message explains the issue
- Plugin cannot be installed

## Troubleshooting

### Issue: Signature Verification Failed

**Symptoms**: Installation fails with signature error

**Solutions**:
- Verify bundle was not corrupted
- Check signature file is present
- Verify public key matches private key
- Use `--allow-unsigned` for testing only

### Issue: Edge Compatibility Check Failed

**Symptoms**: Installation fails with compatibility error

**Solutions**:
- Check system resources (memory, CPU)
- Review edgeCompatibility requirements
- Update plugin manifest if requirements too high
- Upgrade edge device if needed

### Issue: Permission Validation Failed

**Symptoms**: Installation fails with permission error

**Solutions**:
- Review permission requirements
- Remove unnecessary permissions
- Check permission format
- Contact plugin author if permissions seem incorrect

## Best Practices

### 1. Always Sign Bundles

```javascript
// Always sign bundles for production
const result = await installer.createBundle(pluginPath, outputPath, {
  privateKey,
  algorithm: 'SHA256'
});
```

### 2. Declare Accurate Requirements

```json
{
  "edgeCompatibility": {
    "minMemory": 1073741824,  // Accurate memory requirement
    "minCpu": 1,              // Accurate CPU requirement
    "requiredFeatures": []     // Only required features
  }
}
```

### 3. Minimize Permissions

```json
{
  "permissions": {
    "kv": ["only-necessary-namespace"],
    "storage": ["only-necessary-bucket"]
  }
}
```

### 4. Test Offline Installation

- Test bundle creation
- Test signature verification
- Test edge compatibility checks
- Test permission validation

## API Reference

### BundleInstaller.installFromBundle(bundlePath, options)

Install plugin from bundle.

```javascript
const result = await installer.installFromBundle('plugin.lcpkg', {
  skipSignatureVerification: false,
  allowUnsigned: false
});
```

### BundleInstaller.createBundle(pluginPath, outputPath, options)

Create signed bundle.

```javascript
const result = await installer.createBundle('./plugin', './plugin.lcpkg', {
  privateKey,
  algorithm: 'SHA256'
});
```

### BundleInstaller.checkEdgeCompatibility(edgeCompatibility)

Check edge compatibility.

```javascript
const compatible = installer.checkEdgeCompatibility({
  minMemory: 1073741824,
  minCpu: 1
});
```

### BundleInstaller.validatePermissions(permissions)

Validate permissions.

```javascript
await installer.validatePermissions({
  kv: ['namespace1'],
  storage: ['bucket1']
});
```

## Additional Resources

- [Plugin Manifest Specification](../PLUGIN_MANIFEST_SPEC.md)
- [Plugin Marketplace](../PLUGIN_MARKETPLACE_ARCHITECTURE.md)
- [Edge Deployment](./EDGE_DEPLOYMENT.md)

