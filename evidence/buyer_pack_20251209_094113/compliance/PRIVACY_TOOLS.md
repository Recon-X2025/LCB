# Privacy Tools

## Overview

Privacy Tools provide local compliance helpers for data retention policies and data erasure. These tools help ensure compliance with privacy regulations like GDPR, CCPA, and HIPAA.

## Features

- **Data Retention Policies**: Automated data retention and purging
- **Data Erasure**: Complete data deletion for privacy compliance
- **Scheduled Execution**: Automatic retention policy execution
- **Dry Run Support**: Preview operations before execution
- **Audit Logging**: All operations logged for compliance

## Data Retention Policies

### Creating Retention Policies

Retention policies automatically purge data older than a specified number of days.

#### Via API

```bash
POST /api/compliance/retention
Content-Type: application/json

{
  "name": "KV Retention Policy",
  "resourceType": "kv",
  "retentionDays": 90,
  "schedule": {
    "type": "daily",
    "time": "02:00"
  },
  "enabled": true
}
```

**Response:**
```json
{
  "success": true,
  "policy": {
    "id": "retention-1234567890-abc123",
    "name": "KV Retention Policy",
    "resourceType": "kv",
    "retentionDays": 90,
    "schedule": {
      "type": "daily",
      "time": "02:00"
    },
    "enabled": true,
    "nextRun": "2024-01-16T02:00:00Z"
  }
}
```

#### Via CLI

```bash
# Create retention policy
localcloud compliance retention create \
  --name "KV Retention" \
  --type kv \
  --days 90

# With custom schedule
localcloud compliance retention create \
  --name "Weekly Cleanup" \
  --type queue \
  --days 30 \
  --schedule '{"type":"weekly","dayOfWeek":0,"time":"03:00"}'
```

### Schedule Types

#### Daily Schedule

```json
{
  "type": "daily",
  "time": "02:00"
}
```

Runs every day at the specified time.

#### Weekly Schedule

```json
{
  "type": "weekly",
  "dayOfWeek": 0,
  "time": "03:00"
}
```

- `dayOfWeek`: 0 (Sunday) to 6 (Saturday)
- Runs once per week at the specified time

#### Hourly Schedule

```json
{
  "type": "hourly"
}
```

Runs every hour.

### Managing Retention Policies

#### List Policies

```bash
# List all policies
localcloud compliance retention list

# JSON output
localcloud compliance retention list --json
```

#### Run Policy Manually

```bash
# Dry run
localcloud compliance retention run <policyId> --dry-run

# Actual execution
localcloud compliance retention run <policyId>
```

#### Update Policy

```bash
PUT /api/compliance/retention/:policyId
Content-Type: application/json

{
  "retentionDays": 120,
  "enabled": false
}
```

#### Delete Policy

```bash
DELETE /api/compliance/retention/:policyId
```

## Data Erasure

### Erasure Methods

#### Erase by Pattern

Erase all data matching a key pattern:

```bash
# Dry run
localcloud compliance erase pattern "user:test-user:*" --dry-run

# Actual erasure
localcloud compliance erase pattern "user:test-user:*" --yes
```

**API:**
```bash
POST /api/compliance/erase/pattern
Content-Type: application/json

{
  "pattern": "user:test-user:*",
  "dryRun": false,
  "resourceType": "user"
}
```

#### Erase by User ID

Erase all data for a specific user:

```bash
# Dry run
localcloud compliance erase user test-user-123 --dry-run

# Actual erasure
localcloud compliance erase user test-user-123 --yes
```

**API:**
```bash
POST /api/compliance/erase/user/:userId
Content-Type: application/json

{
  "dryRun": false
}
```

**What Gets Erased:**
- User profile data
- User settings
- User KV data
- User queue data
- User features (from feature store)

#### Erase by Tenant

Erase all data for a tenant:

```bash
# Dry run
localcloud compliance erase tenant test-tenant --dry-run

# Actual erasure
localcloud compliance erase tenant test-tenant --yes
```

**API:**
```bash
POST /api/compliance/erase/tenant/:tenant
Content-Type: application/json

{
  "dryRun": false
}
```

#### Erase by Resource Type

Erase all data of a specific resource type:

```bash
# Dry run
localcloud compliance erase resource kv --dry-run

# Actual erasure
localcloud compliance erase resource kv --yes

# With age filter (only items older than 30 days)
localcloud compliance erase resource kv --age 30 --yes
```

**API:**
```bash
POST /api/compliance/erase/resource/:resourceType
Content-Type: application/json

{
  "dryRun": false,
  "age": 30
}
```

### Erasure Verification

Verify that data has been erased:

```bash
# Verify erasure
localcloud compliance erase verify "user:test-user:*"
```

**API:**
```bash
GET /api/compliance/erase/verify?pattern=user:test-user:*
```

**Response:**
```json
{
  "success": true,
  "verified": true,
  "remainingKeys": [],
  "count": 0
}
```

## Examples

### Example 1: Create Retention Policy

```javascript
const scheduler = getRetentionScheduler();
await scheduler.initialize();

const policy = await scheduler.createRetentionPolicy({
  name: 'User Data Retention',
  resourceType: 'user',
  retentionDays: 365,
  schedule: {
    type: 'daily',
    time: '02:00'
  }
});
```

### Example 2: Execute Retention Policy

```javascript
// Dry run
const dryRun = await scheduler.runPolicy(policyId, true);
console.log(`Would purge ${dryRun.itemsToPurge} items`);

// Actual execution
const result = await scheduler.executeRetentionPolicy(policy);
console.log(`Purged ${result.purged} items`);
```

### Example 3: Erase User Data

```javascript
const erasureService = getErasureService();
await erasureService.initialize();

// Dry run
const dryRun = await erasureService.eraseByUserId('user-123', {
  dryRun: true
});
console.log(`Would erase ${dryRun.count} keys`);

// Actual erasure
const result = await erasureService.eraseByUserId('user-123', {
  confirm: true
});
console.log(`Erased ${result.erased} keys`);

// Verify
const verification = await erasureService.verifyErasure('user:user-123:*');
console.log(`Verified: ${verification.verified}`);
```

### Example 4: Erase by Pattern

```javascript
// Erase all test data
const result = await erasureService.eraseByPattern('test:*', {
  confirm: true
});

console.log(`Erased ${result.erased} keys`);
```

### Example 5: Erase Old Data

```javascript
// Erase KV data older than 90 days
const result = await erasureService.eraseByResourceType('kv', {
  age: 90,
  confirm: true
});

console.log(`Erased ${result.erased} old items`);
```

## Erasure Workflow

### Recommended Workflow

1. **Dry Run**: Preview what will be erased
   ```bash
   localcloud compliance erase user test-user --dry-run
   ```

2. **Review**: Check the dry run results
   ```json
   {
     "dryRun": true,
     "userId": "test-user",
     "keys": ["user:test-user:profile", "user:test-user:settings"],
     "count": 2
   }
   ```

3. **Execute**: Perform actual erasure
   ```bash
   localcloud compliance erase user test-user --yes
   ```

4. **Verify**: Confirm erasure completed
   ```bash
   localcloud compliance erase verify "user:test-user:*"
   ```

## Best Practices

### 1. Always Use Dry Run First

Always preview erasure operations before executing:

```bash
localcloud compliance erase user test-user --dry-run
```

### 2. Verify After Erasure

Always verify erasure completed successfully:

```bash
localcloud compliance erase verify "user:test-user:*"
```

### 3. Use Retention Policies

Set up retention policies for automatic cleanup:

```bash
localcloud compliance retention create \
  --name "Auto Cleanup" \
  --type kv \
  --days 90
```

### 4. Age-Based Erasure

Use age filters for selective erasure:

```bash
localcloud compliance erase resource kv --age 90 --yes
```

### 5. Audit Logging

All erasure operations are logged:

```javascript
// Check audit logs
const logs = await auditLogger.search({
  event: 'data-erased',
  userId: 'test-user'
});
```

## Security Considerations

### Confirmation Required

Erasure operations require explicit confirmation:

- CLI: Use `--yes` flag or confirm prompt
- API: Set `confirm: true` in request body
- Dry run: No confirmation needed

### Permission Required

Erasure requires `compliance:erase` permission:

```javascript
// Check permission
if (!hasPermission(user.role, 'compliance', 'erase')) {
  throw new Error('Permission denied');
}
```

### Audit Trail

All erasure operations are logged:

- Event: `data-erased`, `user-data-erased`, `tenant-data-erased`
- Metadata: Includes keys erased, user ID, timestamp
- Success/Failure: Tracked for compliance

## Troubleshooting

### Issue: Erasure Not Completing

**Solution**: 
- Check for locked resources
- Verify permissions
- Review error messages in response

### Issue: Retention Policy Not Running

**Solution**: 
- Verify policy is enabled
- Check next run time
- Ensure scheduler is running

### Issue: Verification Fails

**Solution**: 
- Check pattern matches
- Verify erasure completed
- Review remaining keys

## Additional Resources

- [Compliance Profiles](../compliance/COMPLIANCE.md)
- [Policy Engine](../compliance/POLICY.md)
- [Audit Logging](../audit/AUDIT.md)

---

**Note**: Erasure operations are permanent and cannot be undone. Always use dry run and verification before and after erasure.

