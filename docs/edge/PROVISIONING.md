# Device Provisioning and Onboarding

## Overview

Device Provisioning enables unattended onboarding of edge devices to Local Cloud clusters using one-time tokens and QR codes. This eliminates the need for manual credential exchange and enables secure, automated device onboarding.

## Features

- **One-Time Tokens**: Secure, time-limited provisioning tokens
- **QR Code Generation**: Easy device scanning for provisioning
- **Trust Bootstrap**: Automatic credential generation and cluster join
- **IP Restrictions**: Optional IP-based access control
- **Token Management**: Revocation, expiration, and usage tracking
- **Offline Support**: Tokens can be generated offline and used later

## Architecture

### Components

1. **ProvisioningService** - Main provisioning service
   - Token generation and validation
   - Trust bootstrap
   - QR code generation
   - Token management

2. **Token System** - One-time tokens
   - Secure token generation
   - Expiration management
   - Usage tracking
   - IP restrictions

3. **Trust Bootstrap** - Credential generation
   - Cluster join credentials
   - Node certificates
   - Key management

## Configuration

### Environment Variables

- `PROVISIONING_TOKEN_EXPIRATION` - Default token expiration in ms (default: 3600000 = 1 hour)
- `PROVISIONING_MAX_TOKENS` - Maximum number of active tokens (default: 100)
- `PROVISIONING_CLUSTER_ENDPOINT` - Cluster endpoint URL (default: http://localhost:3001)

### Config Keys

```json
{
  "provisioning": {
    "enabled": true,
    "tokenExpiration": 3600000,
    "maxTokens": 100,
    "clusterEndpoint": "http://localhost:3001"
  }
}
```

## Usage

### Generate Provisioning Token

```bash
# Generate token with default TTL (1 hour)
localcloud provision generate-token

# Generate token with custom TTL
localcloud provision generate-token --ttl 2h

# Generate token with label and save QR code
localcloud provision generate-token \
  --label "Edge Device 1" \
  --save-qr device1-qr.png

# Generate token with IP restrictions
localcloud provision generate-token \
  --allowed-ips "192.168.1.100,192.168.1.101" \
  --max-uses 2
```

### Accept Token and Join Cluster

```bash
# Accept token and join cluster
localcloud provision accept-token <token>

# Accept token with node ID
localcloud provision accept-token <token> \
  --node-id my-node-1 \
  --ip 192.168.1.100

# Accept token and save credentials
localcloud provision accept-token <token> \
  --save-credentials credentials.json
```

### Manage Tokens

```bash
# List all tokens
localcloud provision list-tokens

# Revoke token
localcloud provision revoke-token <token>
```

## Programmatic Usage

### Generate Token

```javascript
import { getProvisioningService } from './src/provisioning/ProvisioningService.js';

const service = getProvisioningService();
await service.initialize();

const result = await service.generateToken({
  ttl: 3600000, // 1 hour
  label: 'Edge Device 1',
  maxUses: 1,
  allowedIPs: ['192.168.1.100']
});

console.log('Token:', result.token);
console.log('QR Code:', result.qrCode);
```

### Accept Token

```javascript
const result = await service.acceptToken(token, {
  nodeId: 'my-node-1',
  ip: '192.168.1.100'
});

console.log('Node ID:', result.nodeId);
console.log('Credentials:', result.credentials);
```

## Token Format

### Token Structure

```
provision-<32-byte-hex>
```

Example: `provision-a1b2c3d4e5f6...`

### QR Code Payload

```json
{
  "token": "provision-...",
  "endpoint": "http://localhost:3001",
  "version": "1.0.0",
  "timestamp": 1234567890
}
```

## Trust Bootstrap Flow

### 1. Token Generation

1. Admin generates provisioning token
2. Token includes expiration, usage limits, IP restrictions
3. QR code generated for easy scanning

### 2. Token Distribution

1. Token shared via QR code or secure channel
2. Device scans QR code or receives token
3. Token validated before use

### 3. Token Acceptance

1. Device accepts token
2. Service validates token (expiration, usage, IP)
3. Trust bootstrap initiated

### 4. Credential Generation

1. Node ID generated or provided
2. Cluster join credentials created
3. Node certificate generated
4. Credentials stored securely

### 5. Cluster Join

1. Device uses credentials to join cluster
2. Cluster validates credentials
3. Node becomes part of cluster

## Security Considerations

### Token Security

1. **Secure Generation**: Cryptographically secure random tokens
2. **Expiration**: Time-limited tokens prevent long-term exposure
3. **Usage Limits**: Single-use or limited-use tokens
4. **IP Restrictions**: Optional IP-based access control
5. **Revocation**: Tokens can be revoked at any time

### Credential Security

1. **Encrypted Storage**: Credentials encrypted at rest
2. **Key Management**: Keys managed via KMS Edge
3. **Certificate Generation**: Node certificates for authentication
4. **Secure Transmission**: HTTPS/TLS for all communication

### Best Practices

1. **Short TTL**: Use short token expiration times
2. **Single Use**: Prefer single-use tokens for security
3. **IP Restrictions**: Use IP restrictions when possible
4. **Secure Channels**: Distribute tokens via secure channels
5. **Token Revocation**: Revoke unused tokens promptly

## QR Code Workflow

### Admin Side

1. Generate token with QR code
2. Display QR code or save to file
3. Share QR code with device operator

### Device Side

1. Scan QR code with device
2. Extract token from QR payload
3. Accept token to join cluster
4. Store credentials securely

## Token Options

### TTL (Time To Live)

- Format: `1h`, `30m`, `2h`, `3600s`
- Default: 1 hour
- Maximum: Configurable

### Max Uses

- Default: 1 (single-use)
- Can be set to allow multiple uses
- Tracks usage count

### IP Restrictions

- Comma-separated list of allowed IPs
- Optional security feature
- Validates IP before acceptance

### Label

- Human-readable token label
- For tracking and management
- Optional metadata

## Troubleshooting

### Issue: Token Expired

**Symptoms**: Token acceptance fails with "expired" error

**Solutions**:
- Generate new token
- Increase TTL if needed
- Check system clock synchronization

### Issue: Token Already Used

**Symptoms**: Token acceptance fails with "maximum uses" error

**Solutions**:
- Generate new token
- Increase max uses if needed
- Check token usage history

### Issue: IP Not Allowed

**Symptoms**: Token acceptance fails with "not allowed" error

**Solutions**:
- Check IP restrictions
- Add IP to allowed list
- Generate token without IP restrictions

### Issue: QR Code Not Scanning

**Symptoms**: QR code cannot be scanned

**Solutions**:
- Increase QR code size
- Check QR code quality
- Use token directly instead of QR code

## API Reference

### ProvisioningService.generateToken(options)

Generate provisioning token.

```javascript
const result = await service.generateToken({
  ttl: 3600000,
  label: 'Device 1',
  maxUses: 1,
  allowedIPs: ['192.168.1.100']
});
```

### ProvisioningService.acceptToken(token, nodeInfo)

Accept token and join cluster.

```javascript
const result = await service.acceptToken(token, {
  nodeId: 'my-node',
  ip: '192.168.1.100'
});
```

### ProvisioningService.revokeToken(token)

Revoke provisioning token.

```javascript
await service.revokeToken(token);
```

### ProvisioningService.listTokens()

List all tokens.

```javascript
const tokens = await service.listTokens();
```

### ProvisioningService.getTokenInfo(token)

Get token information.

```javascript
const info = await service.getTokenInfo(token);
```

## Events

### 'token-generated'

Emitted when token is generated.

```javascript
service.on('token-generated', ({ token, expiresAt }) => {
  console.log(`Token generated: ${token}`);
});
```

### 'token-accepted'

Emitted when token is accepted.

```javascript
service.on('token-accepted', ({ token, nodeInfo, credentials }) => {
  console.log(`Node ${nodeInfo.nodeId} provisioned`);
});
```

### 'token-revoked'

Emitted when token is revoked.

```javascript
service.on('token-revoked', ({ token }) => {
  console.log(`Token revoked: ${token}`);
});
```

## Integration Examples

### Web UI Integration

```javascript
// Generate token for web UI
const { token, qrCode } = await service.generateToken({
  label: 'Web UI Device',
  ttl: 1800000 // 30 minutes
});

// Display QR code in UI
document.getElementById('qr-code').src = qrCode;
```

### Automated Provisioning

```javascript
// Automated provisioning script
const token = process.env.PROVISIONING_TOKEN;
const result = await service.acceptToken(token, {
  nodeId: process.env.NODE_ID,
  ip: process.env.NODE_IP
});

// Save credentials
await writeFile('credentials.json', JSON.stringify(result.credentials));
```

## Additional Resources

- [Cluster Management](../cluster/CLUSTER.md)
- [Security Hardening](./SECURITY_HARDENING.md)
- [Edge Networking](./EDGE_NETWORKING.md)

