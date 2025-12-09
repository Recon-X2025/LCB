# Model Packaging Guide

## Overview

Local Cloud in a Box provides **safe, optional support** for packaging small ML models for local inference. This feature is designed for:

- Packaging pre-trained models for deployment
- Signing models for integrity verification
- Inspecting model packages
- **NOT for model training or remote model hosting**

## Important Policy

### ⚠️ Strict Limitations

1. **No Model Training**: This system does NOT provide model training capabilities. Models must be trained externally using standard ML frameworks.

2. **No Remote Model Hosting**: By default, this system does NOT download or host models from remote sources. All models must be packaged locally.

3. **No Model Distribution**: This system does NOT provide a model marketplace or distribution mechanism. Models are packaged for local use only.

4. **Local Inference Only**: Models are packaged for local inference within the Local Cloud in a Box environment.

5. **User Responsibility**: Users are responsible for:
   - Obtaining models legally
   - Ensuring model compatibility
   - Managing model licenses
   - Validating model safety and security

## Model Package Format (.lcbmodel)

### Structure

`.lcbmodel` is a ZIP archive containing:

```
model.lcbmodel (ZIP archive)
├── model.json          # Model metadata
├── signature.sig       # RSA signature (optional)
└── model files/        # Actual model files
    ├── weights.pth
    ├── config.json
    └── ...
```

### Metadata Format (model.json)

```json
{
  "format": "lcbmodel",
  "version": "1.0.0",
  "id": "my-model",
  "name": "My Model",
  "description": "Model description",
  "version": "1.0.0",
  "framework": "pytorch",
  "created": "2024-01-01T00:00:00Z",
  "files": [
    "weights.pth",
    "config.json"
  ],
  "checksums": {
    "weights.pth": "sha256-hash",
    "config.json": "sha256-hash"
  },
  "config_file": "config.json",
  "total_size": 1048576
}
```

### Signature Format (signature.sig)

```json
{
  "algorithm": "RSA-SHA256",
  "signature": "hex-encoded-signature",
  "timestamp": "2024-01-01T00:00:00Z",
  "payload_hash": "sha256-hash"
}
```

## Usage

### Packaging a Model

#### Using CLI

```bash
# Basic packaging
localcloud model package ./my-model --out my-model.lcbmodel

# With metadata
localcloud model package ./my-model \
  --out my-model.lcbmodel \
  --name "My Model" \
  --description "A sample model" \
  --version "1.0.0" \
  --framework "pytorch"

# With signing
localcloud model package ./my-model \
  --out my-model.lcbmodel \
  --key ./private-key.pem
```

#### Using Python SDK

```python
from localcloud.models import ModelPackager

packager = ModelPackager()

# Basic packaging
packager.package(
    model_dir='./my-model',
    output_path='my-model.lcbmodel'
)

# With metadata
packager.package(
    model_dir='./my-model',
    output_path='my-model.lcbmodel',
    metadata={
        'name': 'My Model',
        'description': 'A sample model',
        'version': '1.0.0',
        'framework': 'pytorch'
    }
)

# With signing
packager.package(
    model_dir='./my-model',
    output_path='my-model.lcbmodel',
    private_key_path='./private-key.pem',
    metadata={
        'name': 'My Model',
        'framework': 'pytorch'
    }
)
```

### Inspecting a Model

#### Using CLI

```bash
# Basic inspection
localcloud model inspect my-model.lcbmodel

# With signature verification
localcloud model inspect my-model.lcbmodel --key ./public-key.pem

# JSON output
localcloud model inspect my-model.lcbmodel --json
```

#### Using Python SDK

```python
from localcloud.models import ModelInspector

inspector = ModelInspector()

# Basic inspection
result = inspector.inspect('my-model.lcbmodel')
print(result)

# With signature verification
result = inspector.inspect(
    'my-model.lcbmodel',
    public_key_path='./public-key.pem'
)

if result['valid']:
    print("Model package is valid")
else:
    print("Model package has errors")
    print(result['checksum_errors'])
```

## Model Directory Structure

### Supported Formats

The packager supports models in various formats:

- **PyTorch**: `.pt`, `.pth` files
- **TensorFlow**: `.pb`, `.h5` files
- **ONNX**: `.onnx` files
- **TensorFlow Lite**: `.tflite` files
- **Pickle**: `.pkl` files
- **Config files**: `.json`, `.yaml`, `.yml`

### Example Structure

```
my-model/
├── weights.pth          # Model weights
├── config.json          # Model configuration
├── model.json           # Optional: model metadata
└── vocab.txt            # Optional: vocabulary file
```

## Signing and Verification

### Generating Keys

```bash
# Generate private key
openssl genrsa -out private-key.pem 2048

# Extract public key
openssl rsa -in private-key.pem -pubout -out public-key.pem
```

### Signing

Models can be signed during packaging to ensure integrity:

```bash
localcloud model package ./my-model \
  --out my-model.lcbmodel \
  --key ./private-key.pem
```

### Verification

Verify model signature:

```bash
localcloud model inspect my-model.lcbmodel --key ./public-key.pem
```

## Validation

### Automatic Validation

The packager automatically validates:

1. **Directory Structure**: Ensures model directory exists and contains model files
2. **File Checksums**: Calculates SHA256 checksums for all files
3. **Metadata**: Validates metadata format and required fields
4. **Signature**: Verifies signature if public key provided

### Checksum Verification

All files in the package are checksummed. During inspection, checksums are verified:

```bash
localcloud model inspect my-model.lcbmodel
```

If checksums don't match, errors will be reported.

## Best Practices

### 1. Model Organization

- Keep model files organized in a single directory
- Use descriptive file names
- Include configuration files (config.json, etc.)
- Document model requirements and dependencies

### 2. Metadata

- Provide clear model name and description
- Specify the ML framework used
- Include version information
- Document model inputs/outputs in description

### 3. Signing

- Always sign models for production use
- Keep private keys secure
- Distribute public keys for verification
- Document signing process

### 4. Security

- Validate models before packaging
- Use checksums to detect tampering
- Sign models for integrity verification
- Review model files for security issues

### 5. Size Considerations

- Keep models small for local inference
- Compress large models if needed
- Consider model quantization
- Document size requirements

## Limitations

### What This System Does NOT Do

1. **Model Training**: No training capabilities provided
2. **Model Downloading**: No automatic model downloading
3. **Model Hosting**: No remote model hosting
4. **Model Distribution**: No model marketplace
5. **Model Execution**: No inference runtime (use your own)

### What This System Does

1. **Model Packaging**: Package models into .lcbmodel format
2. **Model Signing**: Sign models for integrity verification
3. **Model Inspection**: Inspect and validate model packages
4. **Checksum Verification**: Verify file integrity

## Troubleshooting

### Error: "Model directory does not contain recognized model files"

**Solution**: Ensure your model directory contains files with supported extensions:
- `.pkl`, `.h5`, `.pt`, `.pth`, `.onnx`, `.pb`, `.tflite`, `.json`, `.yaml`, `.yml`

### Error: "Private key file not found"

**Solution**: Ensure the private key path is correct and the file exists.

### Error: "Signature verification failed"

**Solution**: 
- Ensure you're using the correct public key
- Verify the model hasn't been tampered with
- Check that the signature was created with the matching private key

### Error: "Checksum mismatch"

**Solution**: 
- The model files may have been modified
- Re-package the model if changes were intentional
- Verify file integrity

## API Reference

### ModelPackager

#### `package(model_dir, output_path, private_key_path=None, metadata=None)`

Package a model directory into .lcbmodel format.

**Parameters:**
- `model_dir` (str): Directory containing model files
- `output_path` (str): Output .lcbmodel file path
- `private_key_path` (str, optional): Path to private key for signing
- `metadata` (dict, optional): Additional metadata

**Returns:**
- `str`: Path to created .lcbmodel file

**Raises:**
- `ValueError`: If model directory is invalid
- `IOError`: If files cannot be read/written

### ModelInspector

#### `inspect(model_path, public_key_path=None)`

Inspect a .lcbmodel package.

**Parameters:**
- `model_path` (str): Path to .lcbmodel file
- `public_key_path` (str, optional): Path to public key for signature verification

**Returns:**
- `dict`: Model information including metadata, signature status, and validation results

**Raises:**
- `ValueError`: If model file is invalid
- `IOError`: If file cannot be read

## Security Considerations

### Model Safety

- **Validate Models**: Always validate models before packaging
- **Review Code**: Review any code included with models
- **Check Licenses**: Ensure models are used in compliance with licenses
- **Monitor Usage**: Monitor model usage for security issues

### Key Management

- **Secure Storage**: Store private keys securely
- **Access Control**: Limit access to signing keys
- **Key Rotation**: Rotate keys periodically
- **Backup**: Backup keys securely

### Package Integrity

- **Checksums**: Always verify checksums
- **Signatures**: Use signatures for production models
- **Validation**: Validate packages before use
- **Audit**: Audit model packages regularly

## Examples

### Example 1: Package PyTorch Model

```bash
# Directory structure
my-pytorch-model/
├── model.pt
└── config.json

# Package
localcloud model package ./my-pytorch-model \
  --out my-pytorch-model.lcbmodel \
  --name "PyTorch Model" \
  --framework "pytorch" \
  --version "1.0.0"
```

### Example 2: Package and Sign ONNX Model

```bash
# Package with signing
localcloud model package ./my-onnx-model \
  --out my-onnx-model.lcbmodel \
  --key ./private-key.pem \
  --name "ONNX Model" \
  --framework "onnx"

# Verify
localcloud model inspect my-onnx-model.lcbmodel \
  --key ./public-key.pem
```

### Example 3: Python SDK Usage

```python
from localcloud.models import ModelPackager, ModelInspector

# Package
packager = ModelPackager()
packager.package(
    model_dir='./my-model',
    output_path='my-model.lcbmodel',
    private_key_path='./private-key.pem',
    metadata={
        'name': 'My Model',
        'description': 'A sample model',
        'version': '1.0.0',
        'framework': 'pytorch'
    }
)

# Inspect
inspector = ModelInspector()
result = inspector.inspect(
    'my-model.lcbmodel',
    public_key_path='./public-key.pem'
)

print(f"Model: {result['metadata']['name']}")
print(f"Valid: {result['valid']}")
```

## Additional Resources

- [Local Cloud in a Box Documentation](../README.md)
- [Python SDK Documentation](../sdks/python/README.md)
- [Security Best Practices](../SECURITY.md)

## Support

For issues or questions:

1. Check this documentation
2. Review error messages
3. Validate model structure
4. Verify file permissions
5. Check system requirements

---

**Remember**: This system is for packaging models only. It does NOT provide model training, downloading, or hosting capabilities.

