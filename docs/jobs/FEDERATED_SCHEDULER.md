# Federated Job Scheduler

## Overview

The Federated Job Scheduler distributes and executes batch tasks across edge nodes. It provides schedule propagation, distributed execution, and result aggregation for deterministic batch jobs (not ML).

## Features

- **Distributed Scheduling**: Schedule jobs across multiple edge nodes
- **Schedule Propagation**: Automatically propagate schedules to target nodes
- **Batch Execution**: Execute tasks in parallel across nodes
- **Result Aggregation**: Collect and aggregate results from all nodes
- **Retry Logic**: Automatic retry for failed jobs
- **Node Management**: Track and manage available nodes
- **Deterministic Tasks**: Designed for batch, deterministic tasks (not ML)

## Architecture

### Components

1. **Scheduler**: Central coordinator for job scheduling
2. **Nodes**: Edge nodes that execute jobs
3. **Storage**: Persistent job and execution state
4. **Cluster Manager**: Node discovery and communication

### Flow

```
1. Create Job
   ↓
2. Schedule Job (determine target nodes)
   ↓
3. Propagate Schedule (send to nodes)
   ↓
4. Execute Job (on each node)
   ↓
5. Aggregate Results (collect from all nodes)
   ↓
6. Update Job Status (completed/failed)
```

## Job Types

### Function Task

Execute a function on nodes:

```json
{
  "type": "function",
  "function": "processData",
  "args": ["arg1", "arg2"]
}
```

### Script Task

Execute a script on nodes:

```json
{
  "type": "script",
  "script": "console.log('Hello from node');"
}
```

### Command Task

Execute a command on nodes:

```json
{
  "type": "command",
  "command": "ls -la /data"
}
```

## API Usage

### Create Job

```bash
POST /api/jobs
Content-Type: application/json

{
  "name": "data-processing",
  "type": "batch",
  "task": {
    "type": "function",
    "function": "processData",
    "args": ["input.csv"]
  },
  "nodes": ["node-1", "node-2"],
  "schedule": {
    "type": "interval",
    "interval": 3600000
  },
  "maxRetries": 3,
  "timeout": 3600000
}
```

**Response:**
```json
{
  "success": true,
  "job": {
    "id": "job-1234567890-abc123",
    "name": "data-processing",
    "status": "pending",
    "createdAt": "2024-01-15T00:00:00Z"
  }
}
```

### Get Job

```bash
GET /api/jobs/:jobId
```

**Response:**
```json
{
  "success": true,
  "job": {
    "id": "job-1234567890-abc123",
    "name": "data-processing",
    "status": "scheduled",
    "scheduledNodes": ["node-1", "node-2"],
    "executions": []
  }
}
```

### List Jobs

```bash
GET /api/jobs?status=pending&type=batch
```

**Query Parameters:**
- `status`: Filter by status (pending, scheduled, running, completed, failed)
- `type`: Filter by type
- `nodeId`: Filter by node ID

**Response:**
```json
{
  "success": true,
  "jobs": [
    {
      "id": "job-1",
      "name": "job-1",
      "status": "pending"
    }
  ],
  "count": 1
}
```

### Update Job

```bash
PUT /api/jobs/:jobId
Content-Type: application/json

{
  "name": "updated-name",
  "maxRetries": 5
}
```

### Delete Job

```bash
DELETE /api/jobs/:jobId
```

### Get Job History

```bash
GET /api/jobs/:jobId/history
```

**Response:**
```json
{
  "success": true,
  "history": [
    {
      "id": "exec-123",
      "jobId": "job-123",
      "startedAt": "2024-01-15T00:00:00Z",
      "completedAt": "2024-01-15T00:01:00Z",
      "status": "completed",
      "nodes": ["node-1", "node-2"],
      "results": [
        {
          "nodeId": "node-1",
          "status": "success",
          "result": "Execution result"
        }
      ]
    }
  ]
}
```

### Retry Job

```bash
POST /api/jobs/:jobId/retry
```

### Get Available Nodes

```bash
GET /api/jobs/nodes
```

**Response:**
```json
{
  "success": true,
  "nodes": [
    {
      "id": "node-1",
      "status": "online",
      "type": "edge"
    }
  ]
}
```

## Job Specification

### Required Fields

- **`name`**: Job name (string)
- **`type`**: Job type (string, e.g., 'batch')
- **`task`**: Task specification (object)

### Optional Fields

- **`schedule`**: Schedule specification
  - `type`: 'interval' or 'cron'
  - `interval`: Interval in milliseconds (for interval type)
  - `pattern`: Cron pattern (for cron type)
- **`nodes`**: Target node IDs (array, empty for all nodes)
- **`maxRetries`**: Maximum retry attempts (default: 3)
- **`timeout`**: Execution timeout in milliseconds (default: 3600000)
- **`metadata`**: Additional metadata (object)

### Schedule Types

#### Interval Schedule

```json
{
  "schedule": {
    "type": "interval",
    "interval": 3600000
  }
}
```

#### Cron Schedule

```json
{
  "schedule": {
    "type": "cron",
    "pattern": "0 0 * * *"
  }
}
```

## Examples

### Example 1: Simple Batch Job

```javascript
const job = await scheduler.createJob({
  name: 'data-cleanup',
  type: 'batch',
  task: {
    type: 'function',
    function: 'cleanupData',
    args: ['/data/temp']
  }
});
```

### Example 2: Scheduled Job

```javascript
const job = await scheduler.createJob({
  name: 'daily-report',
  type: 'batch',
  task: {
    type: 'function',
    function: 'generateReport'
  },
  schedule: {
    type: 'interval',
    interval: 86400000 // 24 hours
  }
});
```

### Example 3: Multi-Node Job

```javascript
const job = await scheduler.createJob({
  name: 'distributed-processing',
  type: 'batch',
  task: {
    type: 'function',
    function: 'processChunk',
    args: ['chunk-1']
  },
  nodes: ['node-1', 'node-2', 'node-3']
});
```

### Example 4: Command Execution

```javascript
const job = await scheduler.createJob({
  name: 'system-check',
  type: 'batch',
  task: {
    type: 'command',
    command: 'df -h'
  },
  timeout: 60000
});
```

### Example 5: Script Execution

```javascript
const job = await scheduler.createJob({
  name: 'custom-script',
  type: 'batch',
  task: {
    type: 'script',
    script: `
      const data = require('./data.json');
      console.log('Processing', data.length, 'items');
    `
  }
});
```

## Schedule Propagation

### How It Works

1. **Job Creation**: Job is created with target nodes
2. **Scheduling**: Scheduler determines when to execute
3. **Propagation**: Schedule message sent to each target node
4. **Execution**: Each node executes the task independently
5. **Aggregation**: Results collected from all nodes

### Propagation Message

```json
{
  "type": "job:schedule",
  "jobId": "job-123",
  "job": {
    "id": "job-123",
    "name": "data-processing",
    "task": {
      "type": "function",
      "function": "processData"
    }
  },
  "timestamp": "2024-01-15T00:00:00Z"
}
```

## Execution Flow

### Execution Message

```json
{
  "type": "job:execute",
  "jobId": "job-123",
  "executionId": "exec-456",
  "task": {
    "type": "function",
    "function": "processData"
  },
  "timeout": 3600000
}
```

### Execution Result

```json
{
  "success": true,
  "result": "Execution result",
  "nodeId": "node-1",
  "executionTime": 1234
}
```

## Node Management

### Available Nodes

Nodes are discovered through the cluster manager:

```javascript
const nodes = await scheduler.getAvailableNodes();
// Returns: [{ id: 'node-1', status: 'online', type: 'edge' }]
```

### Node Selection

- **Specified Nodes**: Use nodes specified in job
- **All Nodes**: Distribute across all available nodes
- **Auto Selection**: Scheduler selects nodes based on load

## Error Handling

### Retry Logic

Jobs automatically retry on failure:

```javascript
const job = await scheduler.createJob({
  name: 'retry-job',
  type: 'batch',
  task: { type: 'function', function: 'test' },
  maxRetries: 3
});
```

### Timeout Handling

Jobs timeout after specified duration:

```javascript
const job = await scheduler.createJob({
  name: 'timeout-job',
  type: 'batch',
  task: { type: 'function', function: 'test' },
  timeout: 60000 // 1 minute
});
```

### Manual Retry

Retry failed jobs manually:

```javascript
await scheduler.retryJob(jobId);
```

## Best Practices

### 1. Use Appropriate Timeouts

Set reasonable timeouts based on task complexity:

```javascript
timeout: 3600000 // 1 hour for complex tasks
timeout: 60000   // 1 minute for simple tasks
```

### 2. Specify Target Nodes

For critical jobs, specify target nodes:

```javascript
nodes: ['node-1', 'node-2'] // Specific nodes
nodes: [] // All available nodes
```

### 3. Handle Failures

Check execution results:

```javascript
const job = await scheduler.getJob(jobId);
const lastExecution = job.executions[job.executions.length - 1];

if (lastExecution.status === 'failed') {
  // Handle failure
}
```

### 4. Use Metadata

Include useful metadata:

```javascript
metadata: {
  priority: 'high',
  owner: 'team-data',
  description: 'Daily data processing'
}
```

### 5. Monitor Job Status

Track job status over time:

```javascript
const history = await scheduler.getJobHistory(jobId);
for (const execution of history) {
  console.log(execution.status, execution.completedAt);
}
```

## Testing

### Simulated Nodes

For testing, the scheduler uses simulated nodes:

```javascript
// Simulated nodes are automatically created
const nodes = await scheduler.getAvailableNodes();
// Returns: ['node-1', 'node-2', 'node-3']
```

### Test Execution

```javascript
const job = await scheduler.createJob({
  name: 'test-job',
  type: 'batch',
  task: { type: 'function', function: 'test' }
});

await scheduler.start();

// Wait for execution
await new Promise(resolve => setTimeout(resolve, 2000));

const updatedJob = await scheduler.getJob(job.id);
expect(updatedJob.status).toBe('completed');
```

## Troubleshooting

### Issue: Job Not Executing

**Solution**: 
- Check scheduler is running
- Verify nodes are available
- Check job status
- Review execution history

### Issue: Schedule Not Propagating

**Solution**: 
- Verify cluster manager is initialized
- Check node connectivity
- Review schedule propagation logs

### Issue: Execution Timeout

**Solution**: 
- Increase timeout value
- Optimize task execution
- Check node performance

### Issue: Results Not Aggregating

**Solution**: 
- Verify all nodes completed
- Check execution results
- Review error messages

## Additional Resources

- [Cluster Management](../cluster/CLUSTER.md)
- [Automation Engine](../automation/AUTOMATION.md)
- [Storage Management](../storage/STORAGE.md)

---

**Note**: The federated job scheduler is designed for deterministic batch tasks. It does not support ML model training or inference.

