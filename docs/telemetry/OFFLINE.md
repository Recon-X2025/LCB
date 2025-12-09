# Offline Telemetry Collection

## Overview

Offline Telemetry Collection enables Local Cloud to collect telemetry data when offline and securely upload it in batches when connectivity resumes. All telemetry data is encrypted at rest and uploaded securely.

## Features

- **Offline Collection**: Collect telemetry data without network connectivity
- **Encrypted Storage**: All telemetry encrypted with AES-256-GCM
- **Batched Upload**: Efficient batch uploads when connectivity resumes
- **Retention Policy**: Automatic cleanup of old telemetry records
- **Archive Management**: Uploaded items marked as archived
- **Auto-Flush**: Automatic upload when connectivity detected

## Architecture

### Components

1. **OfflineTelemetryCollector** - Main telemetry collector
   - Local encrypted buffer store
   - Retention policy management
   - Batched upload functionality
   - Archive management

2. **Encryption** - AES-256-GCM encryption
   - Keys managed via KMS Edge
   - Per-record encryption
   - Secure key storage

3. **Buffer Management** - Local storage
   - Encrypted record storage
   - Buffer size limits
   - Automatic cleanup

## Configuration

### Environment Variables

- `TELEMETRY_BUFFER_PATH` - Buffer storage path (default: ./data/telemetry/buffer)
- `TELEMETRY_MAX_BUFFER_SIZE` - Max buffer size in bytes (default: 100MB)
- `TELEMETRY_MAX_ITEMS` - Max number of items (default: 10000)
- `TELEMETRY_RETENTION_DAYS` - Retention period in days (default: 30)
- `TELEMETRY_BATCH_SIZE` - Upload batch size (default: 100)
- `TELEMETRY_UPLOAD_ENDPOINT` - Upload endpoint URL (default: /api/telemetry/upload)

### Config Keys

```json
{
  "telemetry": {
    "offline": {
      "enabled": true,
      "bufferPath": "./data/telemetry/buffer",
      "maxBufferSize": 104857600,
      "maxItems": 10000,
      "retentionDays": 30,
      "batchSize": 100,
      "uploadEndpoint": "/api/telemetry/upload"
    }
  }
}
```

## Usage

### Collect Telemetry

```javascript
import { getOfflineTelemetryCollector } from './src/telemetry/offlineCollector.js';

const collector = getOfflineTelemetryCollector();
await collector.initialize();

// Collect telemetry data
await collector.collect({
  event: 'user-action',
  userId: 'user-123',
  action: 'login',
  timestamp: new Date().toISOString()
}, {
  source: 'web-app',
  version: '1.0.0'
});
```

### Flush Telemetry

```javascript
// Flush buffered telemetry
const result = await collector.flush({
  batchSize: 100
});

console.log(`Uploaded: ${result.uploaded}, Failed: ${result.failed}`);
```

### Get Statistics

```javascript
const stats = collector.getStats();
console.log(stats);
// {
//   bufferSize: 150,
//   pendingUpload: 150,
//   uploadedCount: 0,
//   archivedCount: 0,
//   ...
// }
```

## CLI Commands

### Flush Telemetry

```bash
# Flush all buffered telemetry
localcloud telemetry flush

# Flush with custom batch size
localcloud telemetry flush --batch-size 50
```

### Collect Telemetry

```bash
# Collect telemetry data
localcloud telemetry collect '{"event":"test","value":123}'

# Collect with metadata
localcloud telemetry collect '{"event":"test"}' \
  --source web-app \
  --version 1.0.0
```

### Get Statistics

```bash
# Show telemetry statistics
localcloud telemetry stats

# Output as JSON
localcloud telemetry stats --json
```

## Encryption

### Encryption Process

1. **Key Management**: Encryption key stored in KMS Edge
2. **Per-Record Encryption**: Each telemetry record encrypted individually
3. **Algorithm**: AES-256-GCM (authenticated encryption)
4. **Key Derivation**: Keys derived from master key via KMS

### Encryption Format

```json
{
  "id": "telemetry-1234567890-abc123",
  "encrypted": {
    "encrypted": "hex-encoded-ciphertext",
    "iv": "hex-encoded-iv",
    "authTag": "hex-encoded-auth-tag"
  },
  "storedAt": "2024-01-01T00:00:00.000Z"
}
```

## Retention Policy

### Policy Rules

1. **Active Records**: Kept until uploaded
2. **Uploaded Records**: Kept for grace period (7 days) then deleted
3. **Old Records**: Records older than retention period are deleted
4. **Buffer Limits**: Oldest items removed when buffer is full

### Cleanup Schedule

- **On Flush**: Cleanup archived items after upload
- **On Collection**: Check buffer limits
- **Periodic**: Scheduled cleanup of old items

## Batched Upload

### Upload Process

1. **Batch Creation**: Group records into batches
2. **Decryption**: Decrypt records for upload
3. **Upload**: Send batch to server
4. **Archive**: Mark uploaded records as archived
5. **Cleanup**: Remove archived items from buffer

### Batch Size

- **Default**: 100 records per batch
- **Configurable**: Via `batchSize` option
- **Optimization**: Balance between efficiency and memory usage

## Offline Workflow

### Scenario: Edge Device Offline

1. **Collection Phase**:
   ```javascript
   // Device goes offline
   await collector.collect({ event: 'sensor-reading', value: 25.5 });
   await collector.collect({ event: 'sensor-reading', value: 26.0 });
   // ... more telemetry collected
   ```

2. **Storage**:
   - Records encrypted and stored locally
   - Buffer grows with collected data
   - No network required

3. **Connectivity Resume**:
   ```javascript
   // Connectivity restored
   await collector.flush();
   // All buffered telemetry uploaded
   ```

4. **Archive**:
   - Uploaded records marked as archived
   - Removed from active buffer
   - Cleaned up after grace period

## Security Considerations

### Data Protection

1. **Encryption at Rest**: All telemetry encrypted before storage
2. **Key Management**: Keys managed via KMS Edge
3. **Access Control**: Only authorized processes can access buffer
4. **Secure Upload**: HTTPS/TLS for upload transmission

### Privacy

1. **No PII by Default**: Telemetry should not contain PII
2. **Anonymization**: Sensitive data should be anonymized
3. **Retention Limits**: Old data automatically deleted
4. **User Control**: Users can disable telemetry collection

## Best Practices

### 1. Collect Meaningful Data

```javascript
// Good: Structured, meaningful data
await collector.collect({
  event: 'function-execution',
  functionId: 'my-function',
  duration: 123,
  success: true
});

// Bad: Unstructured, verbose data
await collector.collect('Function my-function executed in 123ms');
```

### 2. Batch Collection

```javascript
// Collect multiple events at once
const events = [
  { event: 'event-1', data: '...' },
  { event: 'event-2', data: '...' }
];

for (const event of events) {
  await collector.collect(event);
}
```

### 3. Monitor Buffer Size

```javascript
const stats = collector.getStats();
if (stats.bufferSize > stats.maxItems * 0.9) {
  console.warn('Telemetry buffer nearly full');
  // Try to flush or increase limits
}
```

### 4. Handle Upload Failures

```javascript
try {
  await collector.flush();
} catch (err) {
  console.error('Upload failed, will retry later');
  // Records remain in buffer for retry
}
```

## Troubleshooting

### Issue: Buffer Full

**Symptoms**: Cannot collect new telemetry

**Solutions**:
- Increase `maxItems` or `maxBufferSize`
- Flush existing telemetry
- Enable auto-cleanup
- Check retention policy

### Issue: Upload Fails

**Symptoms**: Flush fails with network error

**Solutions**:
- Check connectivity
- Verify upload endpoint
- Check authentication
- Review batch size

### Issue: High Memory Usage

**Symptoms**: Memory usage grows with buffer

**Solutions**:
- Reduce batch size
- Flush more frequently
- Reduce retention period
- Enable compression

## API Reference

### OfflineTelemetryCollector.initialize()

Initialize collector.

```javascript
await collector.initialize();
```

### OfflineTelemetryCollector.collect(data, metadata)

Collect telemetry data.

```javascript
const recordId = await collector.collect({
  event: 'test',
  value: 123
}, {
  source: 'app',
  version: '1.0.0'
});
```

### OfflineTelemetryCollector.flush(options)

Flush buffered telemetry.

```javascript
const result = await collector.flush({
  batchSize: 100
});
```

### OfflineTelemetryCollector.getStats()

Get statistics.

```javascript
const stats = collector.getStats();
```

## Events

### 'telemetry-collected'

Emitted when telemetry is collected.

```javascript
collector.on('telemetry-collected', ({ recordId }) => {
  console.log(`Collected: ${recordId}`);
});
```

### 'batch-uploaded'

Emitted when batch is uploaded.

```javascript
collector.on('batch-uploaded', ({ batchSize, totalUploaded }) => {
  console.log(`Uploaded batch: ${batchSize}, Total: ${totalUploaded}`);
});
```

### 'items-cleaned'

Emitted when items are cleaned up.

```javascript
collector.on('items-cleaned', ({ count }) => {
  console.log(`Cleaned up ${count} items`);
});
```

## Additional Resources

- [Telemetry Best Practices](https://docs.localcloud.io/telemetry)
- [Data Privacy](https://docs.localcloud.io/privacy)
- [Encryption Guide](https://docs.localcloud.io/encryption)

