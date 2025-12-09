# Delta Updates

## Overview

Delta updates provide an offline-friendly mechanism for updating Local Cloud in a Box with minimal bandwidth. Instead of downloading entire release bundles, delta patches contain only the differences between versions.

## Benefits

- **Reduced Bandwidth**: Only download changes, not entire bundles
- **Faster Updates**: Smaller downloads mean faster update times
- **Offline-Friendly**: Can be transferred via USB or other offline methods
- **Signature Verification**: Ensures update integrity and authenticity

## Architecture

### Delta Creation

1. **Extract Bundles**: Both old and new release bundles are extracted
2. **Compute Differences**: Compare files and identify:
   - Added files (new in new version)
   - Modified files (changed between versions)
   - Deleted files (removed in new version)
3. **Create Binary Diffs**: For modified files, create efficient binary diffs
4. **Package Delta**: Bundle all changes into a `.lcdelta` file
5. **Sign Delta**: Optionally sign delta with private key

### Delta Application

1. **Verify Signature**: Check delta signature if provided
2. **Extract Delta**: Unpack delta bundle
3. **Verify Version**: Ensure current version matches delta's old version
4. **Apply Operations**: Execute add/modify/delete operations
5. **Verify Result**: Confirm installation is at new version

## Usage

### Creating Delta Patches

```bash
# Create delta between two versions
localcloud update create-delta old-v1.0.0.lcbundle new-v1.1.0.lcbundle --out update.lcdelta

# Create signed delta
localcloud update create-delta old.lcbundle new.lcbundle \
  --out update.lcdelta \
  --private-key private.pem
```

### Applying Delta Patches

```bash
# Apply delta patch
localcloud update apply-delta update.lcdelta --target /opt/localcloud

# Apply with signature verification
localcloud update apply-delta update.lcdelta \
  --target /opt/localcloud \
  --public-key public.pem \
  --current-version 1.0.0
```

### Verifying Delta Patches

```bash
# Verify delta signature
localcloud update verify-delta update.lcdelta --public-key public.pem
```

## Patching Strategy

### When to Use Delta Updates

Delta updates are recommended when:

- **Bandwidth is Limited**: Edge devices with slow or metered connections
- **Frequent Updates**: Small incremental changes between versions
- **Offline Environments**: Air-gapped or isolated networks
- **Large Bundles**: When full bundles are significantly larger than deltas

### When to Use Full Updates

Full updates are recommended when:

- **Major Version Changes**: Significant architectural changes
- **Delta Size > 50% of Bundle**: When delta is almost as large as full bundle
- **Corrupted Installation**: When current installation is damaged
- **First Installation**: No previous version to patch from

### Recommended Delta Thresholds

| Bundle Size | Delta Threshold | Recommendation |
|------------|----------------|----------------|
| < 10MB | < 2MB | Use delta |
| 10-50MB | < 10MB | Use delta |
| 50-100MB | < 25MB | Use delta |
| > 100MB | < 50MB | Use delta |
| Any | > 50% of bundle | Use full update |

## File Operations

### Add Operation

New files in the new version are added to the installation:

```json
{
  "type": "add",
  "path": "newfeature.js",
  "size": 1024,
  "hash": "abc123..."
}
```

### Modify Operation

Changed files use binary diffs to minimize size:

```json
{
  "type": "modify",
  "path": "app.js",
  "size": 512,
  "hash": "def456...",
  "diffHash": "ghi789..."
}
```

### Delete Operation

Removed files are deleted from the installation:

```json
{
  "type": "delete",
  "path": "oldfile.js"
}
```

## Binary Diff Algorithm

The delta engine uses a chunk-based binary diff algorithm:

1. **Chunking**: New file is split into fixed-size chunks (64KB default)
2. **Reference Detection**: Each chunk is checked against the old file
3. **Compression**: Only new data is stored, references use offsets
4. **Reconstruction**: Old file + diff = new file

### Example

```
Old file: "Hello World"
New file: "Hello New World"

Diff:
- Reference: offset 0, length 6 ("Hello ")
- Data: "New "
- Reference: offset 6, length 5 ("World")
```

## Signature Verification

### Creating Keys

```bash
# Generate key pair
openssl genrsa -out private.pem 2048
openssl rsa -in private.pem -pubout -out public.pem
```

### Signing Deltas

Deltas are signed using RSA with SHA-256:

```bash
localcloud update create-delta old.lcbundle new.lcbundle \
  --out update.lcdelta \
  --private-key private.pem
```

### Verifying Deltas

Before applying, verify the signature:

```bash
localcloud update verify-delta update.lcdelta --public-key public.pem
```

## Offline Update Workflow

### Scenario: Air-Gapped Edge Device

1. **On Connected Machine**:
   ```bash
   # Download new version
   wget https://releases.localcloud.io/v1.1.0.lcbundle
   
   # Create delta
   localcloud update create-delta v1.0.0.lcbundle v1.1.0.lcbundle \
     --out update.lcdelta \
     --private-key private.pem
   ```

2. **Transfer to Edge Device**:
   ```bash
   # Copy delta via USB or other offline method
   scp update.lcdelta edge-device:/tmp/
   ```

3. **On Edge Device**:
   ```bash
   # Verify signature
   localcloud update verify-delta /tmp/update.lcdelta \
     --public-key /etc/localcloud/public.pem
   
   # Apply update
   localcloud update apply-delta /tmp/update.lcdelta \
     --target /opt/localcloud \
     --public-key /etc/localcloud/public.pem \
     --current-version 1.0.0
   ```

## Error Handling

### Version Mismatch

If current version doesn't match delta's old version:

```
Error: Version mismatch: expected 1.0.0, got 0.9.0
```

**Solution**: Apply intermediate deltas or use full update.

### Signature Verification Failure

If signature verification fails:

```
Error: Delta patch signature verification failed
```

**Solution**: Verify public key matches private key used for signing.

### Corrupted Delta

If delta is corrupted or incomplete:

```
Error: Delta manifest not found
```

**Solution**: Re-download or recreate delta patch.

## Best Practices

### 1. Always Verify Signatures

Never apply unsigned or unverified deltas in production:

```bash
localcloud update verify-delta update.lcdelta --public-key public.pem
```

### 2. Test Deltas Before Deployment

Test delta application in a staging environment:

```bash
# Test on staging
localcloud update apply-delta update.lcdelta \
  --target /opt/localcloud-staging \
  --current-version 1.0.0
```

### 3. Keep Previous Versions

Maintain previous version bundles for rollback:

```bash
# Keep old bundle for rollback
cp v1.0.0.lcbundle /backup/
```

### 4. Monitor Delta Sizes

Track delta sizes to optimize update strategy:

```bash
# Check delta size
ls -lh update.lcdelta

# Compare to full bundle
ls -lh v1.1.0.lcbundle
```

### 5. Use Compression

Deltas are automatically compressed, but ensure optimal settings:

```javascript
// In delta engine config
compressionLevel: 6  // Balance between size and speed
```

## Troubleshooting

### Issue: Delta creation fails

**Solution**: Ensure both bundles are valid and accessible:

```bash
# Verify bundles
file old.lcbundle new.lcbundle
# Should show: Zip archive data
```

### Issue: Delta application fails

**Solution**: Check current version and target path:

```bash
# Check current version
cat /opt/localcloud/manifest.json | grep version

# Verify target path exists
ls -la /opt/localcloud
```

### Issue: Signature verification fails

**Solution**: Verify key pair matches:

```bash
# Check key pair
openssl rsa -in private.pem -pubout | diff - public.pem
# Should be empty (no differences)
```

### Issue: Delta too large

**Solution**: Consider using full update instead:

```bash
# Compare sizes
du -h update.lcdelta v1.1.0.lcbundle

# If delta > 50% of bundle, use full update
```

## Performance

### Delta Creation Time

- **Small bundles (< 10MB)**: 1-5 seconds
- **Medium bundles (10-50MB)**: 5-15 seconds
- **Large bundles (> 50MB)**: 15-60 seconds

### Delta Application Time

- **Small deltas (< 1MB)**: < 1 second
- **Medium deltas (1-10MB)**: 1-5 seconds
- **Large deltas (> 10MB)**: 5-30 seconds

### Bandwidth Savings

Typical bandwidth savings:

- **Minor updates**: 80-95% reduction
- **Patch updates**: 60-80% reduction
- **Major updates**: 20-40% reduction

## Security Considerations

1. **Signature Verification**: Always verify delta signatures
2. **Key Management**: Protect private keys, distribute public keys securely
3. **Version Validation**: Ensure version compatibility before applying
4. **Rollback Plan**: Maintain ability to rollback if update fails

## API Reference

### DeltaEngine.createDelta()

```javascript
const result = await deltaEngine.createDelta(
  oldBundlePath,
  newBundlePath,
  outputPath,
  {
    privateKey: '...',  // Optional
    keepTemp: false     // Optional
  }
);
```

### DeltaEngine.applyDelta()

```javascript
const result = await deltaEngine.applyDelta(
  deltaPath,
  targetPath,
  {
    publicKey: '...',        // Optional
    currentVersion: '1.0.0', // Optional
    keepTemp: false          // Optional
  }
);
```

### DeltaEngine.verifyDelta()

```javascript
const isValid = await deltaEngine.verifyDelta(
  deltaPath,
  publicKey
);
```

## Additional Resources

- [Binary Diff Algorithms](https://en.wikipedia.org/wiki/Delta_encoding)
- [RSA Signature Verification](https://en.wikipedia.org/wiki/RSA_(cryptosystem))
- [Offline Update Strategies](https://docs.localcloud.io/updates)

