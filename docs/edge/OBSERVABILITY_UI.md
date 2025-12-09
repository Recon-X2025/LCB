# Edge Observability UI

## Overview

Edge Observability UI provides a lightweight dashboard for monitoring edge node health, network connectivity, telemetry status, and resource usage. Designed for edge deployments with limited resources and intermittent connectivity.

## Features

- **Per-Node Health**: Real-time health status and metrics
- **Link Quality**: Network connectivity and quality metrics
- **Pending Deltas**: Telemetry buffer status
- **Resource Usage**: CPU, memory, and disk usage monitoring
- **Auto-Refresh**: Automatic metric updates
- **Lightweight**: Optimized for low-resource edge devices

## Dashboard

### Access

Navigate to `/edge/dashboard` in the web interface.

### Sections

#### 1. System Health

Displays key system metrics:

- **CPU Usage**: Current CPU utilization percentage
- **Memory Usage**: Memory consumption and available memory
- **Disk Usage**: Disk space usage and available space

Each metric includes:
- Current value
- Status indicator (healthy/warning/critical)
- Additional details (cores, total/used/free)

#### 2. Network Status

Shows network connectivity:

- **Connection Status**: Connected/Disconnected indicator
- **Node Count**: Number of connected nodes
- **Link Quality**: Per-node link quality metrics
  - Quality score (0-100)
  - Latency (ms)
  - Bandwidth (Mbps)
  - Packet loss (%)

#### 3. Telemetry

Displays telemetry collection status:

- **Buffer Size**: Number of records in buffer
- **Pending Upload**: Records waiting to be uploaded
- **Uploaded Count**: Successfully uploaded records
- **Status**: Enabled/Disabled indicator

#### 4. System Information

Shows system metadata:

- **Process Uptime**: Application uptime
- **System Uptime**: System uptime
- **Last Updated**: Timestamp of last metric update

## API

### GET /api/edge/metrics

Returns compact metrics JSON.

**Response:**

```json
{
  "success": true,
  "metrics": {
    "timestamp": "2024-01-01T00:00:00.000Z",
    "system": {
      "cpu": {
        "usage": 45.5,
        "cores": 4
      },
      "memory": {
        "total": 8589934592,
        "used": 4294967296,
        "free": 4294967296,
        "usagePercent": 50.0
      },
      "uptime": {
        "process": 3600,
        "system": 86400
      }
    },
    "network": {
      "connected": true,
      "nodes": ["node-1", "node-2"],
      "linkQuality": {
        "node-1": {
          "quality": 85,
          "latency": 25,
          "bandwidth": 5000000,
          "packetLoss": 0.01
        }
      }
    },
    "telemetry": {
      "enabled": true,
      "bufferSize": 10,
      "pendingUpload": 5,
      "uploadedCount": 15
    },
    "storage": {
      "disk": {
        "total": 107374182400,
        "used": 53687091200,
        "free": 53687091200,
        "usagePercent": 50.0
      }
    }
  }
}
```

### GET /api/edge/nodes/:nodeId/health

Returns health status for a specific node.

**Response:**

```json
{
  "success": true,
  "health": {
    "nodeId": "node-1",
    "health": {
      "score": 85,
      "status": "healthy",
      "timestamp": "2024-01-01T00:00:00.000Z"
    },
    "metrics": {
      "system": { ... },
      "network": { ... },
      "storage": { ... }
    }
  }
}
```

## Health Scoring

### Health Score Calculation

Health score (0-100) is calculated based on:

- **CPU Usage**: Penalty if > 80% (critical) or > 60% (warning)
- **Memory Usage**: Penalty if > 90% (critical) or > 75% (warning)
- **Disk Usage**: Penalty if > 90% (critical) or > 75% (warning)
- **Network Connectivity**: Bonus for good connectivity, penalty for no connectivity

### Health Status

- **Healthy** (80-100): All systems operating normally
- **Degraded** (60-79): Some systems under stress
- **Unhealthy** (40-59): Multiple systems experiencing issues
- **Critical** (0-39): System in critical state

## Link Quality

### Quality Score

Link quality (0-100) is calculated from:

- **Latency Score**: Lower latency = higher score
- **Bandwidth Score**: Higher bandwidth = higher score
- **Packet Loss Score**: Lower loss = higher score

### Quality Levels

- **Good** (80-100): Excellent link quality
- **Fair** (60-79): Acceptable link quality
- **Poor** (0-59): Poor link quality

## Auto-Refresh

### Configuration

- **Default**: Enabled (5 second interval)
- **Toggle**: Checkbox in dashboard header
- **Manual Refresh**: Refresh button

### Refresh Interval

- **Default**: 5 seconds
- **Configurable**: Via browser DevTools or code

## Usage

### Viewing Dashboard

1. Navigate to `/edge/dashboard`
2. Dashboard loads automatically
3. Metrics refresh every 5 seconds (if auto-refresh enabled)

### Monitoring Health

1. Check System Health section for resource usage
2. Review Network Status for connectivity
3. Monitor Telemetry for buffer status
4. Check System Information for uptime

### Troubleshooting

1. **High CPU Usage**: Check running processes
2. **High Memory Usage**: Review memory-intensive operations
3. **High Disk Usage**: Clean up old data
4. **Poor Link Quality**: Check network conditions
5. **Telemetry Buffer Full**: Flush telemetry buffer

## Best Practices

### 1. Regular Monitoring

- Check dashboard regularly
- Set up alerts for critical conditions
- Monitor trends over time

### 2. Resource Management

- Keep CPU usage below 80%
- Keep memory usage below 75%
- Keep disk usage below 75%

### 3. Network Optimization

- Monitor link quality
- Address poor quality links
- Optimize network configuration

### 4. Telemetry Management

- Monitor buffer size
- Flush buffer regularly
- Review pending uploads

## Performance

### Optimization

- **Lightweight Design**: Minimal resource usage
- **Efficient Updates**: Only update changed metrics
- **Caching**: Cache metrics for faster rendering
- **Compression**: Compress API responses

### Resource Usage

- **CPU**: < 1% during idle
- **Memory**: < 10MB for dashboard
- **Network**: < 1KB per refresh

## Troubleshooting

### Issue: Dashboard Not Loading

**Symptoms**: Dashboard shows loading state indefinitely

**Solutions**:
- Check backend server is running
- Verify API endpoint is accessible
- Check browser console for errors
- Verify authentication

### Issue: Metrics Not Updating

**Symptoms**: Metrics remain static

**Solutions**:
- Check auto-refresh is enabled
- Verify API is returning new data
- Check network connectivity
- Refresh manually

### Issue: Incorrect Metrics

**Symptoms**: Metrics show incorrect values

**Solutions**:
- Verify backend metrics collection
- Check system resources
- Review metric calculation logic
- Clear browser cache

## API Reference

### GET /api/edge/metrics

Get edge metrics.

**Query Parameters:**
- None

**Response:**
- `success` (boolean): Request success
- `metrics` (object): Metrics data
- `error` (string, optional): Error message

### GET /api/edge/nodes/:nodeId/health

Get node health.

**Path Parameters:**
- `nodeId` (string): Node identifier

**Response:**
- `success` (boolean): Request success
- `health` (object): Health data
- `error` (string, optional): Error message

## Additional Resources

- [Edge Networking](./EDGE_NETWORKING.md)
- [Edge Telemetry](./OFFLINE.md)
- [Edge Mesh](./MESH.md)

