# Secrets Manager + KMS Documentation

## Overview

The Secrets Manager provides secure secret storage with versioning, rotation policies, and RBAC enforcement. It uses a KMS (Key Management Service) abstraction that supports OS keychain (keytar) with fallback to encrypted keystore.

## Architecture

### KMS Adapter

The KMS Adapter provides a unified interface for secret storage:
- **Primary**: OS keychain via `keytar` (macOS Keychain, Windows Credential Store, Linux Secret Service)
- **Fallback**: Encrypted keystore using AES-256-GCM

Secrets are **never** written to disk in plaintext.

### Secrets Service

- **CRUD Operations**: Create, read, update, delete secrets
- **Versioning**: Automatic version tracking on updates
- **RBAC Enforcement**: Tenant-level isolation and permission checks
- **Audit Logging**: All operations logged to audit log

### Rotation Scheduler

- **Policy-based Rotation**: Automatic rotation based on interval or schedule
- **Rotation History**: Tracks all rotations with timestamps and reasons
- **Manual Rotation**: Support for manual rotation triggers

### Ephemeral Token Manager

- **Secure Injection**: Secrets injected into function runtime via ephemeral tokens
- **No Disk Storage**: Secret values never written to disk
- **TTL-based Expiration**: Tokens expire after configurable TTL
- **Lazy Resolution**: Secrets resolved on-demand, not pre-loaded

## API Endpoints

### Create Secret

**POST** `/api/secrets`

Create a new secret.

**Request Body:**
```json
{
  "key": "DATABASE_PASSWORD",
  "value": "secret-value",
  "description": "Database password",
  "tags": ["database", "production"],
  "rotationPolicy": {
    "enabled": true,
    "interval": "30d",
    "schedule": null
  }
}
```

**Response:**
```json
{
  "success": true,
  "secret": {
    "id": "secret-123",
    "key": "DATABASE_PASSWORD",
    "version": 1,
    "tenant": "default",
    "description": "Database password",
    "tags": ["database", "production"],
    "createdAt": "2024-01-01T00:00:00.000Z",
    "kmsMethod": "keytar"
  }
}
```

### Get Secret (Metadata)

**GET** `/api/secrets/:key`

Get secret metadata (without value).

**Response:**
```json
{
  "secret": {
    "key": "DATABASE_PASSWORD",
    "version": 2,
    "tenant": "default",
    "description": "Database password",
    "tags": ["database", "production"],
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T12:00:00.000Z",
    "rotationPolicy": {
      "enabled": true,
      "interval": "30d"
    }
  }
}
```

### Get Secret Value

**GET** `/api/secrets/:key/value`

Get secret value (requires explicit request).

**Response:**
```json
{
  "key": "DATABASE_PASSWORD",
  "value": "secret-value",
  "version": 2,
  "tenant": "default"
}
```

### Update Secret

**PUT** `/api/secrets/:key`

Update secret (creates new version).

**Request Body:**
```json
{
  "value": "new-secret-value"
}
```

**Response:**
```json
{
  "success": true,
  "secret": {
    "id": "secret-123",
    "key": "DATABASE_PASSWORD",
    "version": 3,
    "tenant": "default",
    "updatedAt": "2024-01-01T13:00:00.000Z"
  }
}
```

### Delete Secret

**DELETE** `/api/secrets/:key`

Delete a secret.

**Response:**
```json
{
  "success": true,
  "message": "Secret DATABASE_PASSWORD deleted successfully"
}
```

### List Secrets

**GET** `/api/secrets`

List all secrets for tenant (metadata only).

**Response:**
```json
{
  "secrets": [
    {
      "id": "secret-123",
      "key": "DATABASE_PASSWORD",
      "version": 2,
      "tenant": "default",
      "description": "Database password",
      "tags": ["database", "production"],
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T12:00:00.000Z",
      "rotationPolicy": {
        "enabled": true,
        "interval": "30d"
      }
    }
  ],
  "count": 1,
  "tenant": "default"
}
```

### Get Secret Versions

**GET** `/api/secrets/:key/versions`

Get version history for a secret.

**Response:**
```json
{
  "success": true,
  "versions": {
    "key": "DATABASE_PASSWORD",
    "tenant": "default",
    "currentVersion": 3,
    "versions": [
      {
        "version": 1,
        "createdAt": "2024-01-01T00:00:00.000Z",
        "createdBy": "user1"
      },
      {
        "version": 2,
        "createdAt": "2024-01-01T12:00:00.000Z",
        "createdBy": "user1"
      },
      {
        "version": 3,
        "createdAt": "2024-01-01T13:00:00.000Z",
        "createdBy": "system"
      }
    ]
  }
}
```

### Set Rotation Policy

**POST** `/api/secrets/:key/rotation-policy`

Set rotation policy for a secret.

**Request Body:**
```json
{
  "policy": {
    "enabled": true,
    "interval": "30d",
    "schedule": null
  }
}
```

**Response:**
```json
{
  "success": true,
  "result": {
    "success": true,
    "key": "DATABASE_PASSWORD",
    "tenant": "default",
    "policy": {
      "enabled": true,
      "interval": "30d"
    }
  }
}
```

### Get Rotation History

**GET** `/api/secrets/:key/rotation-history`

Get rotation history for a secret.

**Response:**
```json
{
  "success": true,
  "history": {
    "rotations": [
      {
        "version": 2,
        "rotatedAt": "2024-01-01T12:00:00.000Z",
        "reason": "Interval: 30d",
        "rotatedBy": "system"
      },
      {
        "version": 3,
        "rotatedAt": "2024-01-01T13:00:00.000Z",
        "reason": "Manual rotation",
        "rotatedBy": "user1"
      }
    ],
    "lastRotation": "2024-01-01T13:00:00.000Z"
  }
}
```

### Rotate Secret

**POST** `/api/secrets/:key/rotate`

Manually rotate a secret.

**Request Body:**
```json
{
  "value": "new-secret-value"
}
```

**Response:**
```json
{
  "success": true,
  "secret": {
    "key": "DATABASE_PASSWORD",
    "tenant": "default",
    "oldVersion": 2,
    "newVersion": 3
  }
}
```

### Get KMS Status

**GET** `/api/secrets/kms/status`

Get KMS adapter status.

**Response:**
```json
{
  "success": true,
  "status": {
    "method": "keytar",
    "fallbackMode": false,
    "available": true
  }
}
```

## Rotation Policies

### Interval-based Rotation

Rotate secret after a specified time interval:

```json
{
  "enabled": true,
  "interval": "30d"
}
```

**Interval Format:**
- `30s` - 30 seconds
- `5m` - 5 minutes
- `2h` - 2 hours
- `30d` - 30 days

### Schedule-based Rotation

Rotate secret at specific times:

```json
{
  "enabled": true,
  "schedule": "12:00"
}
```

**Schedule Format:**
- `HH:MM` - Specific time (e.g., `12:00`, `23:59`)
- `*/N` - Every N minutes (e.g., `*/30` for every 30 minutes)

## Function Runtime Integration

Secrets are injected into function runtime via ephemeral tokens:

```javascript
// In function code
const dbPassword = await context.secrets.DATABASE_PASSWORD.getValue();
```

**Security Features:**
- Secrets never written to disk
- Tokens expire after TTL (default: 5 minutes)
- Lazy resolution (only resolved when accessed)
- Read-only access from functions

## RBAC Enforcement

- **Tenant Isolation**: Secrets are isolated per tenant
- **Permission Checks**: All operations require appropriate permissions
- **Audit Logging**: All secret operations logged

**Required Permissions:**
- `secrets:get` - View secrets
- `secrets:create` - Create secrets
- `secrets:update` - Update/rotate secrets
- `secrets:delete` - Delete secrets

## KMS Methods

### Keytar (OS Keychain)

- **macOS**: Keychain Access
- **Windows**: Credential Manager
- **Linux**: Secret Service (GNOME Keyring, KWallet)

### Encrypted Keystore (Fallback)

- AES-256-GCM encryption
- Stored in `./data/keystore.json`
- Master key in OS keychain (if available)

## Best Practices

1. **Use Rotation Policies**: Enable automatic rotation for sensitive secrets
2. **Monitor Rotation History**: Regularly review rotation history
3. **Version Tracking**: Keep track of secret versions
4. **Audit Logs**: Review audit logs for secret access
5. **KMS Selection**: Prefer OS keychain when available
6. **Token TTL**: Use appropriate TTL for ephemeral tokens
7. **Tenant Isolation**: Ensure proper tenant configuration

## Security Considerations

1. **No Plaintext Storage**: Secrets never written to disk in plaintext
2. **Ephemeral Tokens**: Function runtime uses tokens, not direct values
3. **RBAC**: All operations require proper permissions
4. **Audit Trail**: Complete audit trail of all operations
5. **Versioning**: Track all secret changes
6. **Rotation**: Regular rotation reduces exposure window

