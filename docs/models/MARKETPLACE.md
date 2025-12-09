# Model Marketplace

## Overview

The Model Marketplace provides controls for .lcbmodel distribution with offline license keys. Models can be packaged with marketplace metadata and distributed with license keys that can be activated offline without network access.

## Features

- **Marketplace Metadata**: Models can include marketplace information (publisher, category, pricing, etc.)
- **Offline License Keys**: License keys that work without network access
- **License Activation**: Activate licenses via CLI
- **License Validation**: Validate licenses before model use
- **Offline Operation**: All license operations work offline

## Marketplace Metadata

### Adding Marketplace Metadata to Models

When packaging a model, you can include marketplace metadata:

```python
from localcloud.models import ModelPackager

packager = ModelPackager()

marketplace_metadata = {
    'requiresLicense': True,
    'licenseType': 'paid',
    'publisher': 'Acme ML',
    'category': 'NLP',
    'tags': ['nlp', 'translation', 'bert'],
    'pricing': {
        'type': 'one-time',
        'amount': 99.99,
        'currency': 'USD'
    },
    'version': '1.0.0'
}

packager.package(
    './my-model',
    './my-model.lcbmodel',
    marketplace=marketplace_metadata
)
```

### Marketplace Metadata Fields

- **`requiresLicense`**: Whether the model requires a license (default: `false`)
- **`licenseType`**: License type (`'free'` or `'paid'`)
- **`publisher`**: Publisher name
- **`category`**: Model category (e.g., 'NLP', 'Computer Vision', 'Audio')
- **`tags`**: List of tags for categorization
- **`pricing`**: Pricing information
  - `type`: `'one-time'`, `'subscription'`, or `'usage-based'`
  - `amount`: Price amount
  - `currency`: Currency code (e.g., 'USD')
- **`version`**: Marketplace version

### Checking Marketplace Metadata

```python
from localcloud.models import ModelInspector

inspector = ModelInspector()
result = inspector.inspect('my-model.lcbmodel')

if 'marketplace' in result['metadata']:
    marketplace = result['metadata']['marketplace']
    print(f"Publisher: {marketplace.get('publisher')}")
    print(f"Requires License: {marketplace.get('requiresLicense')}")
```

## License Keys

### License Key Format

License keys are base64-encoded JSON containing:
- Model ID
- Tenant
- Issue date
- Expiration date (optional)
- Maximum activations
- Signature (RSA or HMAC)

### Generating License Keys

#### Using Python SDK

```python
from localcloud.models import generate_license_key
from datetime import datetime, timedelta

# Generate license key
expires_at = datetime.utcnow() + timedelta(days=30)
license_key = generate_license_key(
    model_id='my-model',
    tenant='default',
    expires_at=expires_at,
    max_activations=1,
    private_key_path='./private-key.pem',  # Optional
    metadata={'purchaseId': '12345'}
)

print(f"License Key: {license_key}")
```

#### Using CLI

```bash
# Generate license key (Python script)
python3 -c "
from localcloud.models import generate_license_key
from datetime import datetime, timedelta

expires_at = datetime.utcnow() + timedelta(days=30)
key = generate_license_key('my-model', expires_at=expires_at)
print(key)
"
```

### License Key Parameters

- **`model_id`**: Model identifier (required)
- **`tenant`**: Tenant identifier (default: `'default'`)
- **`expires_at`**: Expiration date (optional, `None` for no expiration)
- **`max_activations`**: Maximum number of activations (default: `1`)
- **`private_key_path`**: Path to private key for RSA signing (optional)
- **`metadata`**: Additional metadata dictionary (optional)

## License Activation

### Activating via CLI

```bash
# Activate with license key
localcloud model license activate my-model --key "BASE64_LICENSE_KEY"

# Activate with license file
localcloud model license activate my-model --file license.txt

# Activate with public key verification
localcloud model license activate my-model --key "BASE64_LICENSE_KEY" --public-key public-key.pem
```

### Activating via Python SDK

```python
from localcloud.models import ModelLicenseManager

manager = ModelLicenseManager()
manager.initialize()

result = manager.activate_license(
    license_key='BASE64_LICENSE_KEY',
    model_id='my-model',
    public_key_path='./public-key.pem'  # Optional
)

if result['success']:
    print(f"License activated for {result['activation']['modelId']}")
    print(f"Remaining activations: {result['remainingActivations']}")
else:
    print(f"Activation failed: {result['error']}")
```

### Activation Result

```json
{
  "success": true,
  "activation": {
    "licenseKey": "...",
    "modelId": "my-model",
    "activatedAt": "2024-01-15T00:00:00Z",
    "tenant": "default",
    "expiresAt": "2024-02-15T00:00:00Z",
    "metadata": {}
  },
  "remainingActivations": 0
}
```

## License Checking

### Check License Status

```bash
# Check license status
localcloud model license check my-model

# JSON output
localcloud model license check my-model --json
```

### Check via Python SDK

```python
from localcloud.models import ModelLicenseManager

manager = ModelLicenseManager()
manager.initialize()

result = manager.check_license('my-model')

if result['licensed']:
    print(f"Model is licensed")
    print(f"Tenant: {result['tenant']}")
    print(f"Expires: {result.get('expiresAt', 'Never')}")
else:
    print(f"Model is not licensed: {result['error']}")
```

## License Management

### List All Licenses

```bash
# List all activated licenses
localcloud model license list

# JSON output
localcloud model license list --json
```

### List via Python SDK

```python
from localcloud.models import ModelLicenseManager

manager = ModelLicenseManager()
manager.initialize()

licenses = manager.list_licenses()

for model_id, license_info in licenses.items():
    print(f"{model_id}: {license_info['activatedAt']}")
```

### Revoke License

```python
from localcloud.models import ModelLicenseManager

manager = ModelLicenseManager()
manager.initialize()

result = manager.revoke_license('my-model')

if result['success']:
    print("License revoked")
```

## License Validation

### Validate License Key

```python
from localcloud.models import validate_license_key

result = validate_license_key(
    license_key='BASE64_LICENSE_KEY',
    model_id='my-model',
    public_key_path='./public-key.pem'  # Optional
)

if result['valid']:
    print(f"License is valid")
    print(f"Model ID: {result['modelId']}")
    print(f"Tenant: {result['tenant']}")
    print(f"Expires: {result.get('expiresAt', 'Never')}")
else:
    print(f"License is invalid: {result['error']}")
```

### Extract License Info

```python
from localcloud.models import ModelLicense

license_manager = ModelLicense()
info = license_manager.extract_license_info('BASE64_LICENSE_KEY')

print(f"Model ID: {info['modelId']}")
print(f"Tenant: {info['tenant']}")
print(f"Issued: {info['issuedAt']}")
```

## Offline Operation

### Offline License Activation

All license operations work offline:

1. **No Network Required**: License validation and activation happen locally
2. **Offline Key Generation**: License keys can be generated offline
3. **Local Storage**: Licenses are stored locally in `./data/licenses/`

### License Storage

Licenses are stored in:
- **`./data/licenses/model-licenses.json`**: Active licenses
- **`./data/licenses/activations.json`**: Activation records

### Offline Workflow

1. **Generate License Key** (on license server or offline):
   ```python
   license_key = generate_license_key('my-model', expires_at=expires_at)
   ```

2. **Transfer License Key** (via file, email, etc.)

3. **Activate License** (on target machine, offline):
   ```bash
   localcloud model license activate my-model --key "LICENSE_KEY"
   ```

4. **Use Model** (license checked automatically)

## Examples

### Example 1: Package Model with Marketplace Metadata

```python
from localcloud.models import ModelPackager

packager = ModelPackager()

marketplace = {
    'requiresLicense': True,
    'licenseType': 'paid',
    'publisher': 'ML Solutions Inc',
    'category': 'Computer Vision',
    'tags': ['cv', 'object-detection', 'yolo'],
    'pricing': {
        'type': 'one-time',
        'amount': 199.99,
        'currency': 'USD'
    }
}

packager.package(
    './yolo-model',
    './yolo-model.lcbmodel',
    marketplace=marketplace
)
```

### Example 2: Generate and Activate License

```python
from localcloud.models import generate_license_key, ModelLicenseManager
from datetime import datetime, timedelta

# Generate license
expires_at = datetime.utcnow() + timedelta(days=90)
license_key = generate_license_key(
    model_id='yolo-model',
    tenant='enterprise-1',
    expires_at=expires_at,
    max_activations=1
)

# Save license key to file
with open('license.txt', 'w') as f:
    f.write(license_key)

# Activate license
manager = ModelLicenseManager()
manager.initialize()

result = manager.activate_license(license_key, 'yolo-model')
print(f"Activation: {result['success']}")
```

### Example 3: Check License Before Use

```python
from localcloud.models import ModelLicenseManager
from localcloud.models import test_model

# Check license
manager = ModelLicenseManager()
manager.initialize()

license_status = manager.check_license('yolo-model')

if not license_status['licensed']:
    print(f"Model requires license: {license_status['error']}")
    exit(1)

# Use model
result = test_model('yolo-model.lcbmodel', {'image': 'test.jpg'})
```

### Example 4: Enterprise License Distribution

```python
# On license server
from localcloud.models import generate_license_key
from datetime import datetime, timedelta

# Generate enterprise license
expires_at = datetime.utcnow() + timedelta(days=365)
license_key = generate_license_key(
    model_id='enterprise-model',
    tenant='enterprise-corp',
    expires_at=expires_at,
    max_activations=10,  # Allow 10 activations
    metadata={
        'purchaseOrder': 'PO-12345',
        'customerId': 'CUST-67890'
    }
)

# Save to file for distribution
with open('enterprise-license.txt', 'w') as f:
    f.write(license_key)
```

## Security Considerations

### RSA Signing

For production use, use RSA signing:

```python
# Generate key pair
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives import serialization

private_key = rsa.generate_private_key(
    public_exponent=65537,
    key_size=2048
)

# Save private key (keep secure!)
with open('private-key.pem', 'wb') as f:
    f.write(private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption()
    ))

# Save public key (can be distributed)
public_key = private_key.public_key()
with open('public-key.pem', 'wb') as f:
    f.write(public_key.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo
    ))
```

### HMAC Signing

For testing, HMAC signing uses a shared secret:

```bash
export MODEL_LICENSE_SECRET="your-secret-key"
```

## Best Practices

### 1. Use RSA Signing for Production

Always use RSA signing for production licenses:

```python
license_key = generate_license_key(
    model_id='my-model',
    private_key_path='./private-key.pem'
)
```

### 2. Set Expiration Dates

Set reasonable expiration dates:

```python
expires_at = datetime.utcnow() + timedelta(days=365)  # 1 year
```

### 3. Limit Activations

Set appropriate activation limits:

```python
max_activations=1  # Single use
max_activations=10  # Enterprise license
```

### 4. Include Metadata

Include useful metadata:

```python
metadata={
    'purchaseId': '12345',
    'customerId': 'CUST-67890',
    'salesRep': 'John Doe'
}
```

### 5. Store Licenses Securely

Keep license keys secure:
- Don't commit to version control
- Use secure file transfer
- Encrypt in transit

## Troubleshooting

### Issue: License Activation Fails

**Solution**: 
- Verify license key is correct
- Check model ID matches
- Verify license hasn't expired
- Check activation limit

### Issue: License Validation Fails

**Solution**: 
- Verify public key matches private key
- Check signature is valid
- Ensure license hasn't expired

### Issue: License Not Found

**Solution**: 
- Check license is activated
- Verify model ID is correct
- Check license storage directory

## Additional Resources

- [Model Packaging](./PACKAGING.md)
- [Model Testing](./DEV_FLOW.md)
- [Model Policy](./POLICY.md)
- [Model Audit](./AUDIT.md)

---

**Note**: All license operations work offline. No network access is required for license activation or validation.

