# Edge Security Hardening

## Overview

Edge Security Hardening provides enterprise-grade security for edge deployments, including hardware-backed keystores, FIPS-compliant cryptography, and secure boot validation.

## Features

- **Hardware-Backed Keystore**: TPM or simulated hardware keystore for key protection
- **FIPS Mode**: FIPS 140-2 compliant cryptographic operations
- **Secure Boot**: Binary signature validation and keystore integrity checks
- **Key Management**: Secure key generation, storage, and lifecycle management
- **Encryption**: AES-256-GCM authenticated encryption
- **Signing**: RSA/ECDSA digital signatures

## Architecture

### Components

1. **KMSEdge** - Main KMS abstraction
   - Hardware-backed keystore interface
   - FIPS mode support
   - Key generation and management
   - Encryption/decryption operations
   - Signing/verification operations

2. **Hardware Keystore** - Hardware-backed key storage
   - TPM keystore (pluggable)
   - Simulated hardware keystore (for development)
   - Key isolation and protection

3. **FIPS Provider** - FIPS-compliant crypto
   - FIPS 140-2 approved algorithms
   - Validated cryptographic modules
   - Compliance verification

4. **Secure Boot** - Boot-time security checks
   - Binary signature validation
   - Keystore integrity verification
   - Configuration validation

## Configuration

### Environment Variables

- `EDGE_KMS_HARDWARE_BACKED` - Enable hardware-backed keystore (default: true)
- `EDGE_KMS_FIPS_MODE` - Enable FIPS mode (default: false)
- `EDGE_KMS_TPM_ENABLED` - Enable TPM support (default: false)
- `EDGE_KMS_KEYSTORE_PATH` - Keystore path (default: ./data/edge/keystore)

### Config Keys

```json
{
  "edge": {
    "kms": {
      "hardwareBacked": true,
      "fipsMode": false,
      "tpmEnabled": false,
      "keystorePath": "./data/edge/keystore"
    }
  }
}
```

## Hardware-Backed Keystore

### TPM Keystore

TPM (Trusted Platform Module) provides hardware-backed key storage:

- **Key Isolation**: Keys never leave TPM
- **Tamper Resistance**: Physical protection
- **Attestation**: Hardware-based verification

**Setup:**

```bash
# Check TPM availability
tpm2_getcap properties-fixed

# Enable TPM in config
export EDGE_KMS_TPM_ENABLED=true
```

### Simulated Hardware Keystore

For development/testing without TPM:

- **Simulated Interface**: Same API as TPM keystore
- **Software Implementation**: Keys stored in memory
- **Easy Testing**: No hardware required

## FIPS Mode

### FIPS 140-2 Compliance

FIPS mode ensures cryptographic operations use FIPS-approved algorithms:

- **AES**: Advanced Encryption Standard (128/192/256)
- **SHA**: Secure Hash Algorithm (SHA-256, SHA-384, SHA-512)
- **RSA**: Rivest-Shamir-Adleman (2048+ bits)
- **GCM**: Galois/Counter Mode for authenticated encryption

### Enabling FIPS Mode

```bash
# Enable FIPS mode
export EDGE_KMS_FIPS_MODE=true

# Verify FIPS provider
node -e "const kms = require('./src/crypto/kms-edge.js'); kms.getKMSEdge({fipsMode: true}).initialize().then(() => console.log('FIPS enabled'))"
```

### FIPS Validation

```javascript
const kmsEdge = getKMSEdge({ fipsMode: true });
await kmsEdge.initialize();

const isValid = await kmsEdge.fipsProvider.verify();
console.log('FIPS provider valid:', isValid);
```

## Secure Boot

### Secure Boot Checklist

1. **Binary Signatures**: All binaries must be signed
2. **Keystore Integrity**: Keystore must be valid and unmodified
3. **File Permissions**: Sensitive files must have correct permissions
4. **Crypto Libraries**: Cryptographic libraries must be available
5. **Environment Security**: No insecure defaults

### Running Secure Boot Script

```bash
# Run secure boot preparation
./scripts/secure-prepare.sh

# Exit codes:
# 0 - All checks passed
# 1 - Critical errors found
```

### Binary Signature Validation

```bash
# Generate signature
openssl dgst -sha256 -sign private.pem -out file.sig file

# Verify signature
openssl dgst -sha256 -verify public.pem -signature file.sig file
```

### Keystore Integrity Verification

```bash
# Verify keystore JSON
node -e "JSON.parse(require('fs').readFileSync('keystore.json', 'utf-8'))"

# Verify keystore via KMS
node -e "const kms = require('./src/crypto/kms-edge.js'); kms.getKMSEdge().initialize().then(k => k.verifyKeystoreIntegrity()).then(r => console.log(JSON.stringify(r, null, 2)))"
```

## Usage

### Initialize KMS Edge

```javascript
import { getKMSEdge } from './src/crypto/kms-edge.js';

const kmsEdge = getKMSEdge({
  hardwareBacked: true,
  fipsMode: false,
  tpmEnabled: false
});

await kmsEdge.initialize();
```

### Generate Keys

```javascript
// Generate hardware-backed key
const key = await kmsEdge.generateKey('my-key', {
  algorithm: 'AES-256',
  usage: ['encrypt', 'decrypt']
});

console.log('Hardware-backed:', key.hardwareBacked);
```

### Encrypt/Decrypt

```javascript
// Encrypt data
const encrypted = await kmsEdge.encrypt('my-key', 'sensitive data');

// Decrypt data
const decrypted = await kmsEdge.decrypt('my-key', encrypted);
```

### Sign/Verify

```javascript
// Sign data
const signature = await kmsEdge.sign('sign-key', 'data to sign');

// Verify signature
const isValid = await kmsEdge.verify('sign-key', 'data to sign', signature);
```

### Verify Integrity

```javascript
// Verify keystore integrity
const result = await kmsEdge.verifyKeystoreIntegrity();

if (result.valid) {
  console.log('Keystore integrity verified');
} else {
  console.error('Integrity check failed:', result.errors);
}
```

## Security Best Practices

### 1. Use Hardware-Backed Keystore

Always enable hardware-backed keystore in production:

```javascript
const kmsEdge = getKMSEdge({
  hardwareBacked: true,
  tpmEnabled: true // If TPM available
});
```

### 2. Enable FIPS Mode for Compliance

Enable FIPS mode for regulatory compliance:

```javascript
const kmsEdge = getKMSEdge({
  fipsMode: true
});
```

### 3. Secure Key Storage

- **Never store keys in plaintext**
- **Use hardware keystore when available**
- **Rotate keys regularly**
- **Use strong key derivation**

### 4. Validate Signatures

Always verify binary signatures before execution:

```bash
./scripts/secure-prepare.sh
if [ $? -ne 0 ]; then
  echo "Security check failed"
  exit 1
fi
```

### 5. Secure File Permissions

Set correct file permissions:

```bash
# Keystore: owner read/write only
chmod 600 keystore.json

# Config: readable by all
chmod 644 config.json

# Scripts: executable by owner
chmod 700 secure-prepare.sh
```

### 6. Environment Security

- **Use strong passwords**: Set `KEYSTORE_PASSWORD`
- **Disable debug mode**: Set `NODE_ENV=production`
- **Limit access**: Use least privilege principle
- **Audit logs**: Enable security auditing

## Threat Model

### Threats Addressed

1. **Key Theft**: Hardware-backed keystore prevents key extraction
2. **Tampering**: Signature validation detects modifications
3. **Weak Crypto**: FIPS mode ensures strong algorithms
4. **Key Exposure**: Keys never leave hardware keystore
5. **Replay Attacks**: Authenticated encryption prevents replay

### Security Guarantees

- **Confidentiality**: AES-256-GCM encryption
- **Integrity**: HMAC/GCM authentication
- **Authenticity**: Digital signatures
- **Non-repudiation**: Cryptographic proof of actions

## Troubleshooting

### Issue: TPM Not Available

**Symptoms**: TPM keystore initialization fails

**Solutions**:
- Check TPM hardware availability
- Install TPM drivers
- Use simulated hardware keystore for development
- Verify TPM is enabled in BIOS

### Issue: FIPS Mode Not Working

**Symptoms**: FIPS provider not available

**Solutions**:
- Check OpenSSL FIPS support
- Install FIPS-validated OpenSSL
- Verify FIPS module is loaded
- Use software mode as fallback

### Issue: Signature Verification Fails

**Symptoms**: Secure boot script fails signature check

**Solutions**:
- Verify public key matches private key
- Check signature file exists
- Regenerate signatures if needed
- Verify file hasn't been modified

### Issue: Keystore Integrity Check Fails

**Symptoms**: Keystore verification fails

**Solutions**:
- Check keystore file exists
- Verify JSON is valid
- Check file permissions
- Restore from backup if corrupted

## Compliance

### FIPS 140-2

FIPS mode provides FIPS 140-2 Level 1 compliance:

- **Approved Algorithms**: AES, SHA, RSA
- **Validated Modules**: FIPS-validated crypto libraries
- **Key Management**: Secure key generation and storage

### Common Criteria

Hardware-backed keystore supports Common Criteria evaluation:

- **Key Isolation**: Keys protected in hardware
- **Tamper Resistance**: Physical protection
- **Access Control**: Restricted key access

## API Reference

### KMSEdge.initialize()

Initialize KMS Edge.

```javascript
await kmsEdge.initialize();
```

### KMSEdge.generateKey(keyId, options)

Generate key.

```javascript
const key = await kmsEdge.generateKey('my-key', {
  algorithm: 'AES-256',
  usage: ['encrypt', 'decrypt']
});
```

### KMSEdge.encrypt(keyId, data, options)

Encrypt data.

```javascript
const encrypted = await kmsEdge.encrypt('my-key', 'data');
```

### KMSEdge.decrypt(keyId, encryptedData, options)

Decrypt data.

```javascript
const decrypted = await kmsEdge.decrypt('my-key', encrypted);
```

### KMSEdge.sign(keyId, data, options)

Sign data.

```javascript
const signature = await kmsEdge.sign('sign-key', 'data');
```

### KMSEdge.verify(keyId, data, signature, options)

Verify signature.

```javascript
const isValid = await kmsEdge.verify('sign-key', 'data', signature);
```

### KMSEdge.verifyKeystoreIntegrity()

Verify keystore integrity.

```javascript
const result = await kmsEdge.verifyKeystoreIntegrity();
```

### KMSEdge.getStatus()

Get KMS status.

```javascript
const status = kmsEdge.getStatus();
```

## Additional Resources

- [FIPS 140-2 Standard](https://csrc.nist.gov/publications/detail/fips/140/2/final)
- [TPM Specification](https://trustedcomputinggroup.org/resource/tpm-library-specification/)
- [Common Criteria](https://www.commoncriteriaportal.org/)

