# Model Audit Logging

## Overview

Model Audit Logging provides comprehensive tracking of model invocations with metadata only (no model internals inspection). All audit logs are stored locally and are searchable without external telemetry.

## Features

- **Metadata-Only Logging**: Logs invocation metadata, not model internals
- **Local Storage**: All logs stored locally in JSONL format
- **Searchable**: Full-text search and filtering capabilities
- **Statistics**: Aggregated statistics and analytics
- **Privacy-Preserving**: Only metadata logged, no sensitive data

## Audit Data

### What is Logged

The audit logger records the following metadata for each model invocation:

- **Invocation ID**: Unique identifier for the invocation
- **Timestamp**: When the invocation occurred
- **Model ID**: Identifier of the model used
- **Tenant**: Tenant identifier
- **User ID**: User who initiated the invocation
- **Input Size**: Size of input data (bytes)
- **Output Size**: Size of output data (bytes)
- **Execution Time**: Time taken for inference (milliseconds)
- **Backend**: Inference backend used (e.g., python)
- **Success Status**: Whether invocation succeeded or failed
- **Error Message**: Error message if invocation failed
- **Resource Limits**: Applied resource limits (CPU, memory, timeout)
- **Input Hash**: SHA256 hash of input (for integrity, not data)
- **Output Hash**: SHA256 hash of output (for integrity, not data)

### What is NOT Logged

- **Model Internals**: No inspection of model weights, architecture, or internals
- **Input Data**: Only hash of input data, not actual input
- **Output Data**: Only hash of output data, not actual output
- **Sensitive Information**: No PII or sensitive data

## Log Format

Audit logs are stored in JSONL (JSON Lines) format:

```
{"id":"abc123","timestamp":"2024-01-01T00:00:00Z","modelId":"my-model",...}
{"id":"def456","timestamp":"2024-01-01T00:01:00Z","modelId":"my-model",...}
```

### Log File Structure

Logs are organized by date:

```
data/audit/models/
├── model-audit-2024-01-01.jsonl
├── model-audit-2024-01-02.jsonl
└── model-audit-2024-01-03.jsonl
```

### Log Entry Schema

```json
{
  "id": "abc123def456",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "modelId": "my-model",
  "tenant": "default",
  "userId": "user-123",
  "metadata": {
    "inputSize": 1024,
    "outputSize": 2048,
    "executionTime": 1234,
    "backend": "python",
    "success": true,
    "error": null,
    "resourceLimits": {
      "cpuPercent": 50,
      "memoryMB": 512,
      "timeout": 30000
    }
  },
  "inputHash": "sha256-hash-of-input",
  "outputHash": "sha256-hash-of-output"
}
```

## API

### GET /api/inference/audit

Search audit logs.

**Authentication**: Required

**Query Parameters:**

- `modelId` (string, optional): Filter by model ID
- `tenant` (string, optional): Filter by tenant
- `userId` (string, optional): Filter by user ID
- `startDate` (string, optional): Start date (ISO format)
- `endDate` (string, optional): End date (ISO format)
- `success` (boolean, optional): Filter by success status
- `limit` (number, optional): Maximum results (default: 100)
- `offset` (number, optional): Pagination offset (default: 0)

**Response:**

```json
{
  "success": true,
  "entries": [
    {
      "id": "abc123",
      "timestamp": "2024-01-01T00:00:00Z",
      "modelId": "my-model",
      "tenant": "default",
      "userId": "user-123",
      "metadata": {...}
    }
  ],
  "total": 1000,
  "limit": 100,
  "offset": 0
}
```

### GET /api/inference/audit/stats

Get audit statistics.

**Authentication**: Required

**Query Parameters:**

- `modelId` (string, optional): Filter by model ID
- `tenant` (string, optional): Filter by tenant
- `startDate` (string, optional): Start date (ISO format)
- `endDate` (string, optional): End date (ISO format)

**Response:**

```json
{
  "success": true,
  "statistics": {
    "totalInvocations": 1000,
    "successfulInvocations": 950,
    "failedInvocations": 50,
    "uniqueModels": 10,
    "uniqueUsers": 25,
    "totalExecutionTime": 1234567,
    "averageExecutionTime": 1234.567,
    "totalInputSize": 1048576,
    "totalOutputSize": 2097152,
    "byBackend": {
      "python": 1000
    },
    "byModel": {
      "model-1": {
        "count": 500,
        "successful": 480,
        "failed": 20,
        "totalExecutionTime": 600000
      }
    },
    "byDay": {
      "2024-01-01": 100,
      "2024-01-02": 150
    }
  }
}
```

## UI

### Model Audit Page

Access the audit page at `/models/audit`.

**Features:**

- **Statistics Dashboard**: Overview of audit statistics
- **Search and Filter**: Filter by model, user, date, status
- **Log Table**: View detailed audit logs
- **Pagination**: Navigate through large result sets

**Statistics Displayed:**

- Total invocations
- Successful vs failed invocations
- Unique models and users
- Average execution time
- Breakdown by backend, model, and day

## Usage

### Automatic Logging

Audit logging is automatic for all model invocations via the inference API. No additional configuration is required.

### Manual Logging

You can also log invocations manually:

```javascript
const { getModelAuditLogger } = require('./audit/ModelAuditLogger.js');
const auditLogger = getModelAuditLogger();

await auditLogger.logInvocation({
  modelId: 'my-model',
  tenant: 'default',
  userId: 'user-123',
  input: {...},
  output: {...},
  inputSize: 1024,
  outputSize: 2048,
  executionTime: 1234,
  backend: 'python',
  success: true,
  resourceLimits: {
    cpuPercent: 50,
    memoryMB: 512,
    timeout: 30000
  }
});
```

### Searching Logs

```javascript
const results = await auditLogger.searchLogs({
  modelId: 'my-model',
  tenant: 'default',
  startDate: '2024-01-01',
  endDate: '2024-01-31',
  success: true,
  limit: 100,
  offset: 0
});
```

### Getting Statistics

```javascript
const stats = await auditLogger.getStatistics({
  modelId: 'my-model',
  tenant: 'default',
  startDate: '2024-01-01',
  endDate: '2024-01-31'
});
```

## Configuration

### Default Configuration

```javascript
const auditLogger = getModelAuditLogger({
  auditPath: './data/audit/models',
  maxLogSize: 100 * 1024 * 1024, // 100 MB
  rotationSize: 10 * 1024 * 1024, // 10 MB per file
  retentionDays: 90 // 90 days
});
```

### Environment Variables

- `MODEL_AUDIT_PATH`: Path to audit log directory
- `MODEL_AUDIT_MAX_SIZE`: Maximum log file size (bytes)
- `MODEL_AUDIT_ROTATION_SIZE`: Size at which to rotate logs (bytes)
- `MODEL_AUDIT_RETENTION_DAYS`: Days to retain logs

## Log Rotation

### Automatic Rotation

Logs are automatically rotated when they exceed the rotation size:

- Old log files are renamed with timestamp suffix
- New log file is created for current date
- Rotation happens transparently during logging

### Retention

Old logs are automatically cleaned up based on retention policy:

- Logs older than retention period are deleted
- Cleanup runs periodically (can be triggered manually)
- Default retention: 90 days

### Manual Cleanup

```javascript
const deleted = await auditLogger.cleanupOldLogs();
console.log(`Deleted ${deleted} old log files`);
```

## Privacy and Security

### Privacy-Preserving

- **No Model Internals**: Model weights, architecture, and internals are never logged
- **No Input/Output Data**: Only hashes of input/output are stored
- **Metadata Only**: Only invocation metadata is logged
- **Local Storage**: All logs stored locally, no external telemetry

### Security

- **Access Control**: Audit logs require authentication
- **Tenant Isolation**: Logs are filtered by tenant
- **Hash Integrity**: Input/output hashes ensure data integrity
- **Secure Storage**: Logs stored in secure directory

## Best Practices

### 1. Regular Monitoring

- Review audit logs regularly
- Monitor for unusual patterns
- Track model usage trends

### 2. Retention Management

- Set appropriate retention periods
- Clean up old logs regularly
- Archive important logs if needed

### 3. Performance

- Use pagination for large result sets
- Filter queries to reduce load
- Cache statistics when possible

### 4. Privacy

- Ensure no sensitive data in metadata
- Review logged fields regularly
- Comply with data retention policies

## Troubleshooting

### Issue: Logs Not Appearing

**Solution**: 
- Check audit logger is initialized
- Verify write permissions on audit directory
- Check for errors in console

### Issue: Search Returns No Results

**Solution**: 
- Verify date range is correct
- Check filter parameters
- Ensure logs exist for specified criteria

### Issue: Log Files Growing Too Large

**Solution**: 
- Reduce rotation size
- Enable automatic cleanup
- Archive old logs

### Issue: Performance Issues

**Solution**: 
- Use pagination
- Add date filters
- Optimize search queries
- Consider log archiving

## Additional Resources

- [Inference Runtime](./RUNTIME.md)
- [Model Packaging](./PACKAGING.md)
- [API Documentation](../api/README.md)

---

**Note**: Model audit logging is designed for local use only. No external telemetry or data transmission occurs.

