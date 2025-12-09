# Compliance & Policy Engine API Documentation

## Overview

The Compliance & Policy Engine provides rule-based compliance management with built-in profiles for GDPR, HIPAA, and default configurations. It includes automated data retention, encryption enforcement, access control, and comprehensive reporting.

## Compliance Profiles

### Available Profiles

1. **default** - Basic compliance profile
   - Retention: 365 days
   - Encryption: Not required
   - Logging Level: info

2. **gdpr-lite** - GDPR compliance profile
   - Retention: 90 days
   - Encryption: Required
   - Logging Level: info
   - Includes right-to-deletion rules

3. **hipaa-lite** - HIPAA compliance profile
   - Retention: 7 years (2555 days)
   - Encryption: Required
   - Logging Level: warn
   - Strict access controls

## API Endpoints

### Get Current Profile

**GET** `/api/compliance/profile`

Get the currently active compliance profile and effective rules.

**Headers:** Requires authentication

**Response:**
```json
{
  "currentProfile": "default",
  "profile": {
    "name": "default",
    "displayName": "Default",
    "description": "Default compliance profile with basic rules",
    "retentionDays": 365,
    "encryptionOfMetadata": false,
    "accessLoggingLevel": "info",
    "ruleCount": 4
  },
  "effectiveRules": [
    {
      "name": "default-retention",
      "type": "retention",
      "category": "storage",
      "enabled": true,
      "retentionDays": 365,
      "resourceTypes": ["kv", "queue", "functions", "containers"]
    }
  ]
}
```

### List All Profiles

**GET** `/api/compliance/profiles`

List all available compliance profiles.

**Headers:** Requires authentication

**Response:**
```json
{
  "profiles": [
    {
      "name": "default",
      "displayName": "Default",
      "description": "Default compliance profile with basic rules",
      "retentionDays": 365,
      "encryptionOfMetadata": false,
      "accessLoggingLevel": "info",
      "ruleCount": 4
    }
  ]
}
```

### Switch Profile

**POST** `/api/compliance/profile/switch`

Switch to a different compliance profile.

**Headers:** Requires authentication and `compliance:update` permission

**Request Body:**
```json
{
  "profileName": "gdpr-lite"
}
```

**Response:**
```json
{
  "success": true,
  "profile": "gdpr-lite",
  "effectiveRules": [...]
}
```

### Preview Rules

**GET** `/api/compliance/rules/preview`

Preview effective rules for current or specified profile.

**Headers:** Requires authentication

**Query Parameters:**
- `profileName` (optional) - Profile to preview (defaults to current)

**Response:**
```json
{
  "profile": "default",
  "rules": [
    {
      "name": "default-retention",
      "type": "retention",
      "category": "storage",
      "enabled": true,
      "retentionDays": 365,
      "resourceTypes": ["kv", "queue"]
    }
  ]
}
```

### Run Retention Dry-Run

**POST** `/api/compliance/retention/dry-run`

Preview what data would be purged by retention policies without actually deleting anything.

**Headers:** Requires authentication and `compliance:execute` permission

**Request Body:**
```json
{
  "resourceType": "kv"  // Optional: filter by resource type
}
```

**Response:**
```json
{
  "success": true,
  "results": {
    "timestamp": "2024-01-01T00:00:00.000Z",
    "mode": "dry-run",
    "resourceType": null,
    "itemsToPurge": [
      {
        "key": "old-key",
        "type": "kv",
        "age": 400,
        "rule": "default-retention",
        "reason": "Data age (400 days) exceeds retention period (365 days)"
      }
    ],
    "totalItems": 100,
    "itemsToKeep": 99,
    "violations": []
  }
}
```

### Execute Retention Job

**POST** `/api/compliance/retention/execute`

Execute the retention job to purge data that violates retention policies.

**Headers:** Requires authentication and `compliance:execute` permission

**Request Body:**
```json
{
  "resourceType": "kv"  // Optional: filter by resource type
}
```

**Response:**
```json
{
  "success": true,
  "results": {
    "mode": "execute",
    "itemsToPurge": [...],
    "purgedItems": ["old-key-1", "old-key-2"],
    "errors": [],
    "totalItems": 100,
    "itemsToKeep": 98
  }
}
```

### Generate Compliance Report

**GET** `/api/compliance/report`

Generate a compliance report in JSON or PDF format.

**Headers:** Requires authentication

**Query Parameters:**
- `format` (optional) - Report format: `json` (default), `pdf`, or `html`

**Response (JSON):**
```json
{
  "generatedAt": "2024-01-01T00:00:00.000Z",
  "profile": {
    "name": "default",
    "displayName": "Default",
    "retentionDays": 365,
    "encryptionOfMetadata": false,
    "accessLoggingLevel": "info"
  },
  "rules": {
    "total": 4,
    "enabled": 4,
    "disabled": 0
  },
  "compliance": {
    "overall": true,
    "checks": {
      "retention": {
        "compliant": true,
        "itemsToPurge": 0,
        "totalItems": 100
      },
      "encryption": {
        "compliant": true,
        "required": false
      },
      "logging": {
        "compliant": true,
        "level": "info"
      }
    }
  },
  "retention": {
    "itemsToPurge": 0,
    "totalItems": 100,
    "itemsToKeep": 100,
    "violations": 0
  },
  "audit": {
    "totalEvents": 50,
    "violations": 0,
    "recentEvents": [...]
  },
  "summary": {
    "status": "COMPLIANT",
    "issues": []
  }
}
```

**Response (PDF/HTML):**
Returns HTML content that can be printed or converted to PDF.

### Check Compliance

**POST** `/api/compliance/check`

Check compliance for a specific resource.

**Headers:** Requires authentication

**Request Body:**
```json
{
  "resourceType": "kv",
  "context": {
    "dataAge": "2023-01-01T00:00:00.000Z",
    "isEncrypted": true,
    "userId": "user-123",
    "userRole": "ADMIN"
  }
}
```

**Response:**
```json
{
  "compliance": {
    "resourceType": "kv",
    "compliant": true,
    "results": [
      {
        "rule": "default-retention",
        "type": "retention",
        "result": "compliant",
        "reason": null,
        "action": null
      },
      {
        "rule": "default-encryption",
        "type": "encryption",
        "result": "compliant",
        "reason": null,
        "action": null
      }
    ]
  }
}
```

## Rule Types

### Retention Rules

Enforce data retention periods. Data older than the retention period will be flagged for purging.

**Rule Structure:**
```json
{
  "name": "retention-rule",
  "type": "retention",
  "category": "storage",
  "enabled": true,
  "retentionDays": 365,
  "resourceTypes": ["kv", "queue"]
}
```

### Encryption Rules

Enforce encryption requirements for data.

**Rule Structure:**
```json
{
  "name": "encryption-rule",
  "type": "encryption",
  "category": "storage",
  "enabled": true,
  "requireEncryption": true,
  "resourceTypes": ["kv", "secrets"]
}
```

### Access Rules

Enforce role-based access controls.

**Rule Structure:**
```json
{
  "name": "access-rule",
  "type": "access",
  "category": "access",
  "enabled": true,
  "allowedRoles": ["ADMIN", "DEV"],
  "deniedRoles": ["READONLY"],
  "resourceTypes": ["secrets"]
}
```

### Logging Rules

Enforce logging levels and required events.

**Rule Structure:**
```json
{
  "name": "logging-rule",
  "type": "logging",
  "category": "logging",
  "enabled": true,
  "logLevel": "info",
  "requiredEvents": ["login", "logout", "data-access"],
  "resourceTypes": ["*"]
}
```

## Scheduled Jobs

Retention jobs run automatically on a daily schedule. The schedule can be configured in the retention job initialization.

## Permissions

- `compliance:get` - View compliance information and reports
- `compliance:update` - Switch compliance profiles
- `compliance:execute` - Execute retention jobs

## Error Responses

**400 Bad Request:**
```json
{
  "error": "profileName is required"
}
```

**403 Forbidden:**
```json
{
  "error": "Forbidden - Insufficient permissions"
}
```

**500 Internal Server Error:**
```json
{
  "error": "Error message"
}
```

