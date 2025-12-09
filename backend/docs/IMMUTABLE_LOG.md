# Immutable Audit Log Documentation

## Overview

The Immutable Audit Log provides tamper-proof logging with SHA-256 hash chaining and RSA signatures. Once an entry is written, it cannot be modified or deleted without detection.

## Features

- **Append-only**: Entries can only be added, never modified or deleted
- **Hash chaining**: Each entry includes the hash of the previous entry
- **RSA signatures**: Each entry is signed with an RSA keypair
- **Segment-based**: Logs are split into segments for efficient management
- **Tenant-level control**: Immutable logging can be enabled/disabled per tenant
- **Tamper detection**: Verification detects any modifications to entries

## Architecture

### Hash Chaining

Each log entry includes:
- `hash`: SHA-256 hash of the entry data
- `previousHash`: Hash of the previous entry in the chain
- `signature`: RSA signature of the entry data

This creates an unbreakable chain where modifying any entry breaks the chain.

### Segments

Logs are split into segments (default: 1000 entries per segment):
- `segment-000000.log`
- `segment-000001.log`
- etc.

This allows efficient reading and verification of specific time ranges.

### Keypair

An RSA-2048 keypair is automatically generated on first initialization:
- Stored in storage: `immutable:keypair`
- Used for signing all entries
- Public key can be exported for external verification

## CLI Commands

### Verify Log

```bash
localcloud audit verify [logfile]
```

Verify the integrity of the immutable log.

**Arguments:**
- `[logfile]` - Optional log file path or segment number. If omitted, verifies all segments.

**Examples:**
```bash
# Verify all segments
localcloud audit verify

# Verify specific segment
localcloud audit verify segment-000000.log
```

**Output:**
```
Verifying immutable log (all segments)...
✓ Log verification passed!
  Verified entries: 150
  Errors: 0
```

### List Segments

```bash
localcloud audit list
```

List all log segments.

**Output:**
```
Found 3 segment(s), 2500 total entries:

Segment 0
  File: segment-000000.log
  Size: 123.45 KB
  Modified: 1/1/2024, 12:00:00 AM

Segment 1
  File: segment-000001.log
  Size: 98.76 KB
  Modified: 1/2/2024, 12:00:00 AM
```

### View Segment

```bash
localcloud audit view <segment>
```

View entries in a specific segment.

**Arguments:**
- `<segment>` - Segment number

**Example:**
```bash
localcloud audit view 0
```

### Set Tenant Immutable Logging

```bash
localcloud audit set-tenant-immutable <tenant> <enabled>
```

Enable or disable immutable logging for a tenant.

**Arguments:**
- `<tenant>` - Tenant name
- `<enabled>` - `true` or `false`

**Examples:**
```bash
# Enable immutable logging
localcloud audit set-tenant-immutable my-tenant true

# Disable immutable logging
localcloud audit set-tenant-immutable my-tenant false
```

### Get Tenant Immutable Status

```bash
localcloud audit get-tenant-immutable <tenant>
```

Get immutable logging status for a tenant.

**Arguments:**
- `<tenant>` - Tenant name

## API Endpoints

### List Segments

**GET** `/api/audit/immutable/segments`

List all log segments.

**Response:**
```json
{
  "segments": [
    {
      "number": 0,
      "file": "segment-000000.log",
      "path": "./data/audit/immutable/segment-000000.log",
      "size": 126464,
      "modified": "2024-01-01T00:00:00.000Z"
    }
  ],
  "totalEntries": 150,
  "count": 1
}
```

### View Segment

**GET** `/api/audit/immutable/segments/:segment`

Get entries in a specific segment.

**Response:**
```json
{
  "segment": {
    "segment": 0,
    "entries": [
      {
        "sequence": 1,
        "timestamp": 1704067200000,
        "tenant": "default",
        "entry": {
          "event": "login",
          "username": "user1"
        },
        "hash": "abc123...",
        "previousHash": null,
        "signature": "xyz789..."
      }
    ],
    "lastHash": "abc123..."
  }
}
```

### Verify Log

**POST** `/api/audit/immutable/verify`

Verify log integrity.

**Request Body:**
```json
{
  "segmentNumber": 0  // Optional, verifies all if omitted
}
```

**Response:**
```json
{
  "success": true,
  "results": {
    "valid": true,
    "errors": [],
    "verifiedEntries": 150,
    "tamperedEntries": []
  }
}
```

### Get Tenant Entries

**GET** `/api/audit/immutable/tenant/:tenant`

Get entries for a specific tenant.

**Query Parameters:**
- `limit` (default: 100) - Maximum entries to return
- `offset` (default: 0) - Offset for pagination

**Response:**
```json
{
  "entries": [
    {
      "sequence": 1,
      "timestamp": 1704067200000,
      "tenant": "my-tenant",
      "entry": { "event": "login" },
      "hash": "abc123...",
      "signature": "xyz789..."
    }
  ],
  "count": 1
}
```

### Set Tenant Immutable

**POST** `/api/audit/immutable/tenant/:tenant/immutable`

Enable or disable immutable logging for a tenant.

**Request Body:**
```json
{
  "enabled": true
}
```

### Get Tenant Immutable Status

**GET** `/api/audit/immutable/tenant/:tenant/immutable`

Get immutable logging status for a tenant.

**Response:**
```json
{
  "tenant": "my-tenant",
  "immutableLogging": true
}
```

## Integration with AuditLogger

The `AuditLogger` automatically writes to the immutable log when available:

```javascript
const auditLogger = getAuditLogger();
await auditLogger.log({
  event: 'login',
  username: 'user1',
  success: true,
  metadata: { tenant: 'my-tenant' }
});
```

The entry is automatically appended to the immutable log if:
- Immutable log is initialized
- Tenant has immutable logging enabled (default: enabled)

## Verification Process

1. **Signature Verification**: Each entry's signature is verified against the public key
2. **Hash Verification**: Each entry's hash is recalculated and compared
3. **Chain Verification**: Each entry's `previousHash` is compared with the previous entry's hash

If any verification fails, the log is marked as tampered.

## Tamper Detection

The verification process detects:
- **Modified entries**: Hash mismatch
- **Broken chain**: Previous hash mismatch
- **Invalid signatures**: Signature verification failure
- **Missing entries**: Gaps in sequence numbers

## Security Considerations

1. **Keypair Protection**: The RSA private key is stored in encrypted storage
2. **Append-only**: File system permissions should prevent modification
3. **Backup**: Regular backups of log segments and keypair
4. **External Verification**: Public key can be exported for external verification

## Storage

- **Log segments**: `./data/audit/immutable/segment-*.log`
- **Keypair**: Stored in storage engine: `immutable:keypair`
- **Metadata**: Stored in storage engine: `immutable:metadata`

## Best Practices

1. **Regular Verification**: Run verification periodically
2. **Backup Keypair**: Export and securely store the keypair
3. **Monitor Segments**: Watch for unusual segment growth
4. **Tenant Configuration**: Configure immutable logging per tenant requirements
5. **External Auditing**: Export public key for external verification tools

## Use Cases

- **Compliance**: Meet regulatory requirements for audit logging
- **Security**: Detect unauthorized access or modifications
- **Forensics**: Investigate security incidents with tamper-proof logs
- **Auditing**: Provide verifiable audit trail for operations

