# Observability API Documentation

## Overview

The Observability system provides Prometheus metrics, distributed tracing, and alert management for Local Cloud in a Box.

## Prometheus Metrics

### Metrics Endpoint

**GET** `/metrics`

Exports metrics in Prometheus format. This endpoint is public and does not require authentication.

**Response:**
```
# HELP lcb_system_cpu_percent CPU usage percentage
# TYPE lcb_system_cpu_percent gauge
lcb_system_cpu_percent 45.2

# HELP lcb_system_memory_used_bytes Memory used in bytes
# TYPE lcb_system_memory_used_bytes gauge
lcb_system_memory_used_bytes 2147483648

# HELP lcb_service_requests_total Total number of requests
# TYPE lcb_service_requests_total counter
lcb_service_requests_total{service="kv-store"} 1234

# HELP lcb_queue_depth Queue depth
# TYPE lcb_queue_depth gauge
lcb_queue_depth{queue="default"} 42

# HELP lcb_function_execution_time_seconds Function execution time in seconds
# TYPE lcb_function_execution_time_seconds histogram
lcb_function_execution_time_seconds{function="my-function"} 0.123
```

**Available Metrics:**
- `lcb_system_cpu_percent` - CPU usage percentage
- `lcb_system_memory_used_bytes` - Memory used in bytes
- `lcb_system_memory_total_bytes` - Total memory in bytes
- `lcb_system_uptime_seconds` - System uptime in seconds
- `lcb_system_load_average` - Load average
- `lcb_service_requests_total{service="..."}` - Total requests per service
- `lcb_service_errors_total{service="..."}` - Total errors per service
- `lcb_service_latency_seconds{service="..."}` - Request latency per service
- `lcb_queue_depth{queue="..."}` - Queue depth per queue
- `lcb_function_execution_time_seconds{function="..."}` - Function execution time
- `lcb_kv_ops_per_sec` - KV operations per second
- `lcb_service_uptime_seconds{service="..."}` - Service uptime

## Tracing

### Get Trace

**GET** `/api/traces/:traceId`

Get trace details by trace ID.

**Headers:** Requires authentication

**Response:**
```json
{
  "trace": {
    "traceId": "trace-1704067200000-abc123",
    "parentTraceId": null,
    "startTime": 1704067200000,
    "endTime": 1704067201000,
    "duration": 1000,
    "spans": [
      {
        "name": "http.request",
        "startTime": 1704067200000,
        "endTime": 1704067201000,
        "duration": 1000,
        "metadata": {
          "method": "GET",
          "url": "/api/services",
          "statusCode": 200
        }
      }
    ],
    "metadata": {
      "statusCode": 200,
      "responseTime": 1000
    }
  }
}
```

**Trace ID Propagation:**
- Trace IDs are automatically generated for each request
- Trace ID is included in response header: `x-trace-id`
- Trace IDs can be propagated via headers: `x-trace-id`, `trace-id`, or `x-request-id`

## Alert Management

### List Alert Rules

**GET** `/api/alerts/rules`

List all alert rules.

**Headers:** Requires authentication and `alerts:get` permission

**Response:**
```json
{
  "rules": [
    {
      "id": "alert-123",
      "name": "High CPU Usage",
      "description": "Alert when CPU exceeds 80%",
      "condition": {
        "metric": "system.cpu",
        "operator": "gt",
        "threshold": 80
      },
      "window": 60,
      "severity": "warning",
      "action": {
        "type": "log"
      },
      "enabled": true,
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T00:00:00.000Z"
    }
  ],
  "count": 1
}
```

### Get Alert Rule

**GET** `/api/alerts/rules/:id`

Get a specific alert rule.

**Headers:** Requires authentication and `alerts:get` permission

**Response:**
```json
{
  "rule": {
    "id": "alert-123",
    "name": "High CPU Usage",
    "description": "Alert when CPU exceeds 80%",
    "condition": {
      "metric": "system.cpu",
      "operator": "gt",
      "threshold": 80
    },
    "window": 60,
    "severity": "warning",
    "action": {
      "type": "log"
    },
    "enabled": true
  }
}
```

### Create Alert Rule

**POST** `/api/alerts/rules`

Create a new alert rule.

**Headers:** Requires authentication and `alerts:create` permission

**Request Body:**
```json
{
  "name": "High CPU Usage",
  "description": "Alert when CPU exceeds 80%",
  "condition": {
    "metric": "system.cpu",
    "operator": "gt",
    "threshold": 80,
    "metricPath": ""
  },
  "window": 60,
  "severity": "warning",
  "action": {
    "type": "log"
  },
  "enabled": true
}
```

**Response:**
```json
{
  "success": true,
  "rule": {
    "id": "alert-123",
    "name": "High CPU Usage",
    ...
  }
}
```

### Update Alert Rule

**PUT** `/api/alerts/rules/:id`

Update an existing alert rule.

**Headers:** Requires authentication and `alerts:update` permission

**Request Body:**
```json
{
  "enabled": false,
  "threshold": 90
}
```

**Response:**
```json
{
  "success": true,
  "rule": {
    "id": "alert-123",
    ...
  }
}
```

### Delete Alert Rule

**DELETE** `/api/alerts/rules/:id`

Delete an alert rule.

**Headers:** Requires authentication and `alerts:delete` permission

**Response:**
```json
{
  "success": true,
  "message": "Alert rule alert-123 deleted"
}
```

### Get Active Alerts

**GET** `/api/alerts/active`

Get all currently active alerts.

**Headers:** Requires authentication and `alerts:get` permission

**Response:**
```json
{
  "alerts": [
    {
      "ruleId": "alert-123",
      "ruleName": "High CPU Usage",
      "severity": "warning",
      "active": true,
      "triggeredAt": 1704067200000,
      "lastTriggered": 1704067200000,
      "count": 1,
      "message": "Alert: High CPU Usage - system.cpu gt 80"
    }
  ],
  "count": 1
}
```

### Test Alert Rule

**POST** `/api/alerts/rules/:id/test`

Manually trigger an alert rule for testing.

**Headers:** Requires authentication and `alerts:update` permission

**Response:**
```json
{
  "success": true,
  "message": "Alert triggered successfully"
}
```

## Alert Rule DSL

### Condition

The condition defines when an alert should trigger.

```json
{
  "metric": "system.cpu",
  "operator": "gt",
  "threshold": 80,
  "metricPath": ""
}
```

**Metrics:**
- `system.cpu` - CPU usage percentage
- `system.memory` - Memory usage percentage
- `queue.depth` - Queue depth (requires `metricPath` for queue name)
- `function.execution_time` - Function execution time (requires `metricPath` for function ID)
- `service.errors` - Service error count (requires `metricPath` for service name)
- `custom` - Custom metric from registry (requires `metricPath`)

**Operators:**
- `gt` - Greater than
- `gte` - Greater than or equal
- `lt` - Less than
- `lte` - Less than or equal
- `eq` - Equal
- `ne` - Not equal

**Threshold:** Numeric value to compare against

**Metric Path:** Optional path to specific metric (e.g., queue name, function ID)

### Window

Evaluation window in seconds. The condition must be met for the entire window duration.

### Severity

Alert severity levels:
- `info` - Informational
- `warning` - Warning
- `error` - Error
- `critical` - Critical

### Action

Action to take when alert triggers:

```json
{
  "type": "log"  // "log", "audit", or "notification"
}
```

**Action Types:**
- `log` - Log to console
- `audit` - Write to audit log
- `notification` - Emit notification event (can be extended with webhooks, email, etc.)

## Example Alert Rules

### High CPU Usage
```json
{
  "name": "High CPU Usage",
  "description": "Alert when CPU exceeds 80%",
  "condition": {
    "metric": "system.cpu",
    "operator": "gt",
    "threshold": 80
  },
  "window": 60,
  "severity": "warning",
  "action": {
    "type": "audit"
  }
}
```

### Queue Depth Alert
```json
{
  "name": "High Queue Depth",
  "description": "Alert when queue depth exceeds 1000",
  "condition": {
    "metric": "queue.depth",
    "operator": "gt",
    "threshold": 1000,
    "metricPath": "default"
  },
  "window": 30,
  "severity": "error",
  "action": {
    "type": "notification"
  }
}
```

### Function Execution Time Alert
```json
{
  "name": "Slow Function Execution",
  "description": "Alert when function takes longer than 5 seconds",
  "condition": {
    "metric": "function.execution_time",
    "operator": "gt",
    "threshold": 5000,
    "metricPath": "my-function"
  },
  "window": 60,
  "severity": "warning",
  "action": {
    "type": "log"
  }
}
```

## Permissions

- `alerts:get` - View alert rules and active alerts
- `alerts:create` - Create alert rules
- `alerts:update` - Update alert rules and test alerts
- `alerts:delete` - Delete alert rules
- `traces:get` - View traces

## Error Responses

**400 Bad Request:**
```json
{
  "error": "name is required"
}
```

**404 Not Found:**
```json
{
  "error": "Alert rule alert-123 not found"
}
```

**500 Internal Server Error:**
```json
{
  "error": "Error message"
}
```

