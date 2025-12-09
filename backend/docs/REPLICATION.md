# Replication System Documentation

## Overview

The Replication Queue provides cross-node replication using an append-only log with ACK (acknowledgment) model. It supports recovery from node loss and state reconciliation.

## Architecture

### Append-Only Log

All write operations are appended to a replication log file (`./data/replication/replication.log`). Each entry contains:
- Sequence number
- Operation ID
- Timestamp
- Operation (type, key, value, namespace)

### ACK Model

Operations are tracked in pending replications until acknowledged:
- Operations are stored in memory and metadata
- Nodes acknowledge operations they've received
- Operations are removed from pending once acked
- Supports multi-node replication (multiple ACKs)

### Metadata

Replication metadata is stored in `./data/replication/metadata.json`:
- `lastSequence` - Last sequence number
- `lastAckedSequence` - Last acknowledged sequence
- `pendingOperations` - List of pending operations

## API Endpoints

### Append Operation

**POST** `/api/replication/append`

Append an operation to the replication log.

**Request Body:**
```json
{
  "operation": {
    "type": "put",
    "key": "kv:key1",
    "value": { "data": "value" },
    "namespace": "default"
  }
}
```

**Response:**
```json
{
  "success": true,
  "operationId": "op-1704067200000-abc123"
}
```

### Acknowledge Operation

**POST** `/api/replication/ack`

Acknowledge that an operation has been received and applied.

**Request Body:**
```json
{
  "operationId": "op-1704067200000-abc123",
  "nodeId": "node-1"
}
```

**Response:**
```json
{
  "success": true,
  "result": {
    "operationId": "op-1704067200000-abc123",
    "acked": true
  }
}
```

### Get Pending Operations

**GET** `/api/replication/pending`

Get operations pending acknowledgment.

**Query Parameters:**
- `nodeId` (optional) - Filter operations not acked by this node

**Response:**
```json
{
  "operations": [
    {
      "sequence": 1,
      "operationId": "op-123",
      "timestamp": 1704067200000,
      "operation": {
        "type": "put",
        "key": "kv:key1",
        "value": { "data": "value" }
      },
      "retries": 0,
      "acked": false,
      "ackedBy": []
    }
  ],
  "count": 1
}
```

### Get Operations Since Sequence

**GET** `/api/replication/operations`

Get operations since a specific sequence number.

**Query Parameters:**
- `since` (default: 0) - Sequence number to start from

**Response:**
```json
{
  "operations": [
    {
      "sequence": 1,
      "operationId": "op-123",
      "timestamp": 1704067200000,
      "operation": {
        "type": "put",
        "key": "kv:key1",
        "value": { "data": "value" }
      }
    }
  ],
  "count": 1
}
```

### Get Replication Status

**GET** `/api/replication/status`

Get replication queue status.

**Response:**
```json
{
  "status": {
    "lastSequence": 10,
    "lastAckedSequence": 8,
    "pendingCount": 2,
    "pendingOperations": [
      {
        "operationId": "op-123",
        "sequence": 9,
        "timestamp": 1704067200000,
        "retries": 0,
        "acked": false,
        "ackedBy": []
      }
    ]
  }
}
```

### Replay Log

**POST** `/api/replication/replay`

Replay operations from the log (for recovery).

**Request Body:**
```json
{
  "fromSequence": 0
}
```

**Response:**
```json
{
  "success": true,
  "results": {
    "replayed": 10,
    "errors": []
  }
}
```

### Reconcile State

**POST** `/api/replication/reconcile`

Reconcile state with another node.

**Request Body:**
```json
{
  "otherNodeSequence": 5,
  "otherNodeOperations": [
    {
      "sequence": 6,
      "operationId": "op-456",
      "operation": {
        "type": "put",
        "key": "kv:key2",
        "value": { "data": "value2" }
      }
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "results": {
    "reconciled": 1,
    "conflicts": [],
    "applied": ["op-456"]
  }
}
```

## Operation Types

### Put Operation

```json
{
  "type": "put",
  "key": "kv:key1",
  "value": { "data": "value" },
  "namespace": "default"
}
```

### Delete Operation

```json
{
  "type": "delete",
  "key": "kv:key1",
  "namespace": "default"
}
```

### Update Operation

```json
{
  "type": "update",
  "key": "kv:key1",
  "value": { "data": "updated" },
  "namespace": "default"
}
```

## Recovery Process

### Node Loss Scenario

1. **Detect node loss** - Other nodes notice node is down
2. **Identify missing operations** - Check last acked sequence
3. **Replay log** - Replay operations from last known good state
4. **Reconcile state** - Compare with other nodes and apply missing operations

### Recovery Routine

```javascript
// 1. Get last known sequence
const status = replicationQueue.getStatus();
const lastSequence = status.lastAckedSequence;

// 2. Replay log from last sequence
const results = await replicationQueue.replayLog(lastSequence);

// 3. Get operations from other nodes
const otherNodeOps = await fetchOperationsFromOtherNode();

// 4. Reconcile state
const reconcileResults = await replicationQueue.reconcileState(
  otherNodeOps.lastSequence,
  otherNodeOps.operations
);
```

## Cross-Node Replication Flow

1. **Node A** writes data → Appends to replication log
2. **Node A** broadcasts operation to other nodes
3. **Node B** receives operation → Applies to storage
4. **Node B** sends ACK back to Node A
5. **Node A** marks operation as acked
6. **Node A** removes from pending after all nodes ACK

## Conflict Resolution

When reconciling state:
- Operations are applied in sequence order
- Conflicts are detected if operation fails
- Last-write-wins strategy (higher sequence wins)
- Conflicts are logged for manual resolution

## Best Practices

1. **Regular ACKs** - Nodes should acknowledge operations promptly
2. **Log Rotation** - Clean up old acked operations periodically
3. **State Reconciliation** - Run reconciliation periodically
4. **Backup Before Recovery** - Always backup before replaying logs
5. **Monitor Pending** - Watch for operations stuck in pending state

## Storage

Replication data is stored in `./data/replication/`:
- `replication.log` - Append-only log file
- `metadata.json` - Replication metadata

## Performance Considerations

- Append-only log is fast (O(1) append)
- In-memory pending operations for quick access
- Periodic cleanup of old operations
- Batch operations for efficiency

