# Feature Store

## Overview

The Feature Store provides a local feature store for deterministic feature lookups stored in KV/SQLite with ACID-like guarantees. It supports versioning, checksum verification, and batch operations.

## Features

- **ACID-like Guarantees**: Atomicity, consistency, isolation, and durability
- **Versioning**: Track feature history with version numbers
- **Checksum Verification**: Automatic integrity checking
- **Locking**: Prevent concurrent modification conflicts
- **Batch Operations**: Atomic batch puts and gets
- **Metadata Support**: Store additional metadata with features
- **Storage**: Uses KV/SQLite backend

## Architecture

### Storage Structure

- **Features**: `feature:{key}` - Current feature value
- **Versions**: `feature-version:{key}:{version}` - Version history
- **Locks**: `feature-lock:{key}` - Lock information (in-memory)

### ACID-like Properties

1. **Atomicity**: Batch operations are atomic (all or nothing)
2. **Consistency**: Checksum verification ensures data integrity
3. **Isolation**: Locking prevents concurrent modification conflicts
4. **Durability**: Features persist to storage immediately

## API Usage

### Create or Update Feature

```bash
PUT /api/features/:key
Content-Type: application/json

{
  "value": { "feature": "value" },
  "metadata": {
    "source": "pipeline",
    "type": "numeric"
  }
}
```

**Response:**
```json
{
  "success": true,
  "feature": {
    "key": "user-age",
    "value": { "feature": "value" },
    "version": 1,
    "checksum": "sha256-hash",
    "metadata": {
      "source": "pipeline",
      "type": "numeric",
      "createdAt": "2024-01-15T00:00:00Z",
      "updatedAt": "2024-01-15T00:00:00Z"
    }
  }
}
```

### Get Feature

```bash
GET /api/features/:key
GET /api/features/:key?history=true
```

**Response:**
```json
{
  "success": true,
  "feature": {
    "key": "user-age",
    "value": { "feature": "value" },
    "version": 3,
    "checksum": "sha256-hash",
    "metadata": {
      "createdAt": "2024-01-15T00:00:00Z",
      "updatedAt": "2024-01-15T01:00:00Z"
    },
    "history": [
      {
        "version": 3,
        "value": { "feature": "value" },
        "timestamp": "2024-01-15T01:00:00Z"
      }
    ]
  }
}
```

### Get Feature by Version

```bash
GET /api/features/:key/version/:version
```

**Response:**
```json
{
  "success": true,
  "version": {
    "version": 2,
    "value": { "feature": "old-value" },
    "timestamp": "2024-01-15T00:30:00Z",
    "metadata": {}
  }
}
```

### Get Feature History

```bash
GET /api/features/:key/history?limit=10
```

**Response:**
```json
{
  "success": true,
  "history": [
    {
      "version": 3,
      "value": { "feature": "value" },
      "timestamp": "2024-01-15T01:00:00Z"
    },
    {
      "version": 2,
      "value": { "feature": "old-value" },
      "timestamp": "2024-01-15T00:30:00Z"
    }
  ]
}
```

### List Features

```bash
GET /api/features?prefix=user-&metadata={"source":"pipeline"}
```

**Query Parameters:**
- `prefix`: Filter by key prefix
- `metadata`: JSON object for metadata filtering

**Response:**
```json
{
  "success": true,
  "features": [
    {
      "key": "user-age",
      "value": { "age": 25 },
      "version": 1
    }
  ],
  "count": 1
}
```

### Delete Feature

```bash
DELETE /api/features/:key
```

**Response:**
```json
{
  "success": true,
  "message": "Feature user-age deleted"
}
```

### Batch Put Features

```bash
POST /api/features/batch
Content-Type: application/json

{
  "features": [
    {
      "key": "feature-1",
      "value": { "value": 1 },
      "metadata": {}
    },
    {
      "key": "feature-2",
      "value": { "value": 2 },
      "metadata": {}
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "features": [
    {
      "key": "feature-1",
      "value": { "value": 1 },
      "version": 1
    },
    {
      "key": "feature-2",
      "value": { "value": 2 },
      "version": 1
    }
  ],
  "count": 2
}
```

### Batch Get Features

```bash
POST /api/features/batch/get
Content-Type: application/json

{
  "keys": ["feature-1", "feature-2", "feature-3"]
}
```

**Response:**
```json
{
  "success": true,
  "features": [
    {
      "key": "feature-1",
      "value": { "value": 1 },
      "version": 1
    },
    {
      "key": "feature-2",
      "value": { "value": 2 },
      "version": 1
    },
    null
  ],
  "count": 3
}
```

### Verify Feature

```bash
GET /api/features/:key/verify
```

**Response:**
```json
{
  "success": true,
  "valid": true,
  "feature": {
    "key": "user-age",
    "version": 1
  }
}
```

### Get Statistics

```bash
GET /api/features/stats
```

**Response:**
```json
{
  "success": true,
  "statistics": {
    "totalFeatures": 100,
    "totalVersions": 250,
    "storageSize": 0
  }
}
```

## CLI Usage

### Put Feature

```bash
# From JSON string
localcloud feature put user-age --value '{"age": 25}'

# From file
localcloud feature put user-age --file feature.json

# With metadata
localcloud feature put user-age --value '{"age": 25}' --metadata '{"source":"pipeline"}'

# JSON output
localcloud feature put user-age --value '{"age": 25}' --json
```

### Get Feature

```bash
# Get feature
localcloud feature get user-age

# With history
localcloud feature get user-age --history

# JSON output
localcloud feature get user-age --json
```

### List Features

```bash
# List all features
localcloud feature list

# Filter by prefix
localcloud feature list --prefix user-

# JSON output
localcloud feature list --json
```

### Delete Feature

```bash
localcloud feature delete user-age
```

### Verify Feature

```bash
# Verify feature integrity
localcloud feature verify user-age

# JSON output
localcloud feature verify user-age --json
```

### Get Statistics

```bash
# Get statistics
localcloud feature stats

# JSON output
localcloud feature stats --json
```

## Examples

### Example 1: Basic Feature Storage

```javascript
const featureStore = getFeatureStore();
await featureStore.initialize();

// Put feature
const feature = await featureStore.putFeature('user-age', { age: 25 });

// Get feature
const retrieved = await featureStore.getFeature('user-age');
console.log(retrieved.value); // { age: 25 }
```

### Example 2: Feature with Metadata

```javascript
const feature = await featureStore.putFeature(
  'user-age',
  { age: 25 },
  {
    source: 'user-profile',
    type: 'numeric',
    pipeline: 'feature-pipeline-v1'
  }
);

console.log(feature.metadata.source); // 'user-profile'
```

### Example 3: Version History

```javascript
// Create initial feature
await featureStore.putFeature('user-age', { age: 25 });

// Update feature
await featureStore.putFeature('user-age', { age: 26 });

// Get history
const history = await featureStore.getFeatureHistory('user-age');
console.log(history.length); // 2

// Get specific version
const v1 = await featureStore.getFeatureVersion('user-age', 1);
console.log(v1.value.age); // 25
```

### Example 4: Batch Operations

```javascript
// Batch put
const features = [
  { key: 'feature-1', value: { value: 1 } },
  { key: 'feature-2', value: { value: 2 } },
  { key: 'feature-3', value: { value: 3 } }
];

const results = await featureStore.batchPutFeatures(features);
console.log(results.length); // 3

// Batch get
const keys = ['feature-1', 'feature-2', 'feature-3'];
const retrieved = await featureStore.batchGetFeatures(keys);
console.log(retrieved.length); // 3
```

### Example 5: Feature Verification

```javascript
// Put feature
await featureStore.putFeature('user-age', { age: 25 });

// Verify integrity
const verification = await featureStore.verifyFeature('user-age');
if (verification.valid) {
  console.log('Feature is valid');
} else {
  console.error('Feature is invalid:', verification.error);
}
```

## ACID-like Guarantees

### Atomicity

Batch operations are atomic - either all features are updated or none:

```javascript
try {
  await featureStore.batchPutFeatures([
    { key: 'feature-1', value: { v: 1 } },
    { key: 'feature-2', value: { v: 2 } }
  ]);
} catch (err) {
  // If one fails, all are rolled back
}
```

### Consistency

Checksums ensure data integrity:

```javascript
// Feature automatically gets checksum
const feature = await featureStore.putFeature('test', { value: 123 });

// Checksum verified on get
const retrieved = await featureStore.getFeature('test');
// If checksum mismatch, error is thrown
```

### Isolation

Locking prevents concurrent modification:

```javascript
// Lock acquired automatically during put
await featureStore.putFeature('test', { value: 1 });

// Concurrent updates are serialized
// No lost updates
```

### Durability

Features persist immediately:

```javascript
await featureStore.putFeature('test', { value: 123 });

// Feature is immediately available
// Survives process restart
```

## Best Practices

### 1. Use Meaningful Keys

Use descriptive, hierarchical keys:

```javascript
// Good
await featureStore.putFeature('user:123:age', { age: 25 });
await featureStore.putFeature('user:123:location', { city: 'NYC' });

// Bad
await featureStore.putFeature('f1', { age: 25 });
```

### 2. Include Metadata

Add useful metadata:

```javascript
await featureStore.putFeature(
  'user-age',
  { age: 25 },
  {
    source: 'user-profile-api',
    pipeline: 'feature-pipeline-v1',
    timestamp: new Date().toISOString()
  }
);
```

### 3. Use Batch Operations

For multiple features, use batch operations:

```javascript
// Good - atomic
await featureStore.batchPutFeatures([
  { key: 'f1', value: { v: 1 } },
  { key: 'f2', value: { v: 2 } }
]);

// Less efficient
await featureStore.putFeature('f1', { v: 1 });
await featureStore.putFeature('f2', { v: 2 });
```

### 4. Verify Critical Features

Verify features after important operations:

```javascript
await featureStore.putFeature('critical-feature', { value: 123 });
const verification = await featureStore.verifyFeature('critical-feature');
if (!verification.valid) {
  // Handle error
}
```

### 5. Use Version History

Track changes with version history:

```javascript
// Get current and history
const feature = await featureStore.getFeature('user-age', true);
console.log('Current version:', feature.version);
console.log('History:', feature.history);
```

## Troubleshooting

### Issue: Feature Not Found

**Solution**: 
- Check key spelling
- Verify feature exists with `list` command
- Check prefix filters

### Issue: Checksum Mismatch

**Solution**: 
- Feature data may be corrupted
- Verify feature integrity
- Check storage backend

### Issue: Lock Timeout

**Solution**: 
- Feature may be locked by another operation
- Wait and retry
- Check for stuck locks

### Issue: Batch Operation Fails

**Solution**: 
- Check all feature keys are valid
- Verify values are serializable
- Review error messages

## Additional Resources

- [Storage Management](../storage/STORAGE.md)
- [API Reference](../api/API.md)
- [CLI Guide](../cli/CLI.md)

---

**Note**: The feature store provides ACID-like guarantees for deterministic feature lookups. All operations are synchronous and immediately durable.

