# Edge Mesh Networking

## Overview

Edge Mesh Networking provides an optional peer-to-peer overlay network with bandwidth-aware routing and compression for intermittent WAN environments. It enables nodes to maintain connectivity even when direct paths degrade by automatically switching to alternate routes.

## Features

- **Peer-to-Peer Overlay**: Direct connections between nodes
- **Bandwidth-Aware Routing**: Route selection based on latency and bandwidth
- **Automatic Failover**: Switches to alternate routes when paths degrade
- **LZ4 Compression**: Optional compression for payloads to reduce bandwidth
- **Adaptive Compression**: Automatically enables compression when bandwidth is low
- **Telemetry**: Per-connection statistics and monitoring
- **Multi-Hop Routing**: Routes messages through intermediate nodes

## Architecture

### Components

1. **EdgeMesh** - Main mesh networking manager
   - Peer-to-peer overlay network
   - Route selection and management
   - Compression handling
   - Telemetry collection

2. **Routing Table** - Dynamic routing information
   - Best routes to each destination
   - Route costs based on latency/bandwidth
   - Automatic updates

3. **Telemetry** - Connection statistics
   - Latency measurements
   - Bandwidth measurements
   - Packet loss tracking
   - Compression statistics

### Network Topology

```
Node A <---> Node B <---> Node C
  |            |            |
  +------------+------------+
         Mesh Overlay
```

Nodes maintain direct connections and share routing information to enable multi-hop routing.

## Configuration

### Environment Variables

- `EDGE_MESH_ENABLED` - Enable mesh networking (default: false)
- `MESH_COMPRESSION_THRESHOLD` - Minimum size for compression (default: 1024 bytes)
- `MESH_ROUTE_UPDATE_INTERVAL` - Route update interval in ms (default: 5000)
- `MESH_BANDWIDTH_WINDOW` - Bandwidth measurement window in ms (default: 60000)
- `MESH_MAX_HOPS` - Maximum hops for routing (default: 5)

### Config Keys

```json
{
  "edge": {
    "mesh": {
      "enabled": true,
      "enableCompression": true,
      "compressionThreshold": 1024,
      "routeUpdateInterval": 5000,
      "bandwidthWindow": 60000,
      "maxHops": 5
    }
  }
}
```

## Route Selection

### Cost Calculation

Route cost is calculated based on:

- **Latency**: Average round-trip time (ms)
- **Bandwidth**: Average throughput (bytes/s)
- **Packet Loss**: Percentage of lost packets

```
Cost = latency + (1 / bandwidth_MB_per_sec) * 1000 + packet_loss * 100
```

### Route Selection Algorithm

1. **Direct Route**: If destination is directly connected, use direct route
2. **Routing Table**: Check cached routes in routing table
3. **Peer Routes**: Query connected peers for routes to destination
4. **Best Route**: Select route with lowest cost
5. **Update Table**: Cache best route in routing table

### Example

```
Node A wants to send to Node D:

Direct: A -> D (cost: 1000, unavailable)
Route 1: A -> B -> D (cost: 200)
Route 2: A -> C -> D (cost: 300)

Selected: Route 1 (lowest cost)
```

## Compression

### When Compression is Used

Compression is automatically enabled when:

1. **Size Threshold**: Payload size > compression threshold (default: 1KB)
2. **Low Bandwidth**: Average bandwidth < 1MB/s
3. **Explicit Request**: Compression explicitly requested

### Compression Algorithm

- **LZ4**: Fast compression algorithm (if available)
- **Fallback**: zlib gzip (if LZ4 not available)

### Compression Header

Each compressed message includes:

```
[1 byte: compression flag] [4 bytes: payload length] [payload]
```

## Failover

### Automatic Failover

When a route fails or degrades:

1. **Detect Failure**: Connection error or high latency
2. **Remove Route**: Remove failed route from routing table
3. **Find Alternate**: Search for alternate route to destination
4. **Switch Route**: Update routing table with new route
5. **Retry Message**: Retry message with new route

### Failover Scenarios

#### Scenario 1: Direct Connection Fails

```
Before: A -> B
After:  A -> C -> B
```

#### Scenario 2: Intermediate Node Fails

```
Before: A -> B -> D
After:  A -> C -> D
```

#### Scenario 3: Path Degrades

```
Before: A -> B (low latency, high bandwidth)
After:  A -> C (B path degraded, C is better)
```

## Telemetry

### Per-Connection Stats

Each peer connection tracks:

- **Latency**: Array of recent latency measurements (ms)
- **Bandwidth**: Array of recent bandwidth measurements (bytes/s)
- **Packet Loss**: Percentage of lost packets
- **Compression**: Whether compression is enabled
- **Bytes Sent/Received**: Total bytes transferred
- **Packets Sent/Received**: Total packets transferred

### Telemetry Updates

Telemetry is updated:

- **On Message**: When messages are sent/received
- **Periodic**: Every route update interval (default: 5s)
- **On Measurement**: When latency/bandwidth is measured

### Adaptive Compression

Compression is automatically enabled/disabled based on:

- **Bandwidth**: < 1MB/s enables compression
- **Latency**: High latency may enable compression
- **Packet Loss**: High packet loss may enable compression

## Usage

### Initialize Mesh

```javascript
import { getEdgeMesh } from './src/cluster/mesh.js';

const mesh = getEdgeMesh({
  nodeId: 'node-1',
  enableCompression: true,
  compressionThreshold: 1024
});

await mesh.initialize();
```

### Send Message

```javascript
// Send to directly connected peer
await mesh.sendToPeer('node-2', {
  type: 'data',
  payload: 'Hello'
});

// Send via mesh routing
await mesh.sendMessage('node-5', {
  type: 'data',
  payload: 'Hello'
});
```

### Get Statistics

```javascript
const stats = mesh.getStats();
console.log(stats);
// {
//   nodeId: 'node-1',
//   peers: 3,
//   routes: 5,
//   connections: 3,
//   telemetry: {
//     'node-2': {
//       latency: 10,
//       bandwidth: 1000000,
//       compressionEnabled: false,
//       ...
//     }
//   }
// }
```

### Get Routing Table

```javascript
const routingTable = mesh.getRoutingTable();
console.log(routingTable);
// [
//   {
//     destination: 'node-5',
//     nextHop: 'node-2',
//     cost: 200,
//     hops: 2,
//     path: ['node-1', 'node-2', 'node-5']
//   }
// ]
```

## Multi-Node Scenarios

### Scenario 1: Linear Topology

```
A <-> B <-> C <-> D
```

- A to D: Route through B and C (3 hops)
- If B fails: No route (single path)
- If C fails: No route (single path)

### Scenario 2: Mesh Topology

```
    A
   /|\
  B-C-D
   \|/
    E
```

- A to E: Multiple routes available
- If one path fails: Automatic failover to alternate
- Better resilience and performance

### Scenario 3: Star Topology

```
    A
   /|\
  B C D
```

- All nodes connect to central node A
- A to B/C/D: Direct routes
- B to C: Route through A (2 hops)

## Performance

### Latency

- **Direct Connection**: < 10ms (LAN)
- **1 Hop**: +5-20ms per hop
- **Multi-Hop**: Latency accumulates

### Bandwidth

- **Direct Connection**: Full link bandwidth
- **Multi-Hop**: Limited by slowest link
- **Compression**: Reduces bandwidth usage by 50-80%

### Overhead

- **Routing Updates**: ~1KB every 5s per peer
- **Telemetry**: ~100 bytes per measurement
- **Compression**: CPU overhead, bandwidth savings

## Best Practices

### 1. Enable Compression for Low Bandwidth

```javascript
const mesh = getEdgeMesh({
  enableCompression: true,
  compressionThreshold: 512 // Lower threshold for low bandwidth
});
```

### 2. Adjust Route Update Interval

```javascript
// More frequent updates for unstable networks
const mesh = getEdgeMesh({
  routeUpdateInterval: 2000 // 2s updates
});

// Less frequent updates for stable networks
const mesh = getEdgeMesh({
  routeUpdateInterval: 10000 // 10s updates
});
```

### 3. Monitor Telemetry

```javascript
setInterval(() => {
  const stats = mesh.getStats();
  for (const [peerId, telemetry] of Object.entries(stats.telemetry)) {
    if (telemetry.latency > 1000) {
      console.warn(`High latency to ${peerId}: ${telemetry.latency}ms`);
    }
    if (telemetry.bandwidth < 100000) {
      console.warn(`Low bandwidth to ${peerId}: ${telemetry.bandwidth} bytes/s`);
    }
  }
}, 10000);
```

### 4. Handle Route Failures

```javascript
mesh.on('route-lost', ({ destination }) => {
  console.warn(`Route lost to ${destination}`);
  // Implement fallback logic
});

mesh.on('route-failover', ({ destination, oldRoute, newRoute }) => {
  console.log(`Route failover to ${destination}: ${oldRoute.nextHop} -> ${newRoute.nextHop}`);
});
```

## Troubleshooting

### Issue: High Latency

**Symptoms**: Messages take long time to deliver

**Solutions**:
- Check network connectivity
- Reduce route update interval
- Enable compression to reduce payload size
- Check for network congestion

### Issue: Route Not Found

**Symptoms**: Cannot find route to destination

**Solutions**:
- Ensure destination is reachable through mesh
- Check max hops setting
- Verify peer connections
- Wait for routing table updates

### Issue: Compression Not Working

**Symptoms**: Compression not enabled despite low bandwidth

**Solutions**:
- Check compression threshold
- Verify bandwidth measurements
- Check if LZ4 is available
- Manually enable compression

### Issue: Frequent Failovers

**Symptoms**: Routes changing frequently

**Solutions**:
- Increase route update interval
- Adjust cost calculation weights
- Check network stability
- Increase bandwidth window

## Security Considerations

1. **Message Authentication**: Verify message authenticity
2. **Route Validation**: Validate routes before using
3. **Compression**: Compression doesn't provide security
4. **Telemetry**: Don't expose sensitive telemetry data

## API Reference

### EdgeMesh.initialize()

Initialize mesh network.

```javascript
await mesh.initialize();
```

### EdgeMesh.sendToPeer(peerId, message, options)

Send message to directly connected peer.

```javascript
await mesh.sendToPeer('node-2', { type: 'data', payload: 'Hello' }, {
  compress: true // Optional compression
});
```

### EdgeMesh.sendMessage(destination, message, options)

Send message via mesh routing.

```javascript
await mesh.sendMessage('node-5', { type: 'data', payload: 'Hello' });
```

### EdgeMesh.findRoute(destination)

Find best route to destination.

```javascript
const route = mesh.findRoute('node-5');
```

### EdgeMesh.getStats()

Get mesh statistics.

```javascript
const stats = mesh.getStats();
```

### EdgeMesh.getRoutingTable()

Get current routing table.

```javascript
const routingTable = mesh.getRoutingTable();
```

## Events

### 'peer-connected'

Emitted when peer connects.

```javascript
mesh.on('peer-connected', ({ peerId }) => {
  console.log(`Peer connected: ${peerId}`);
});
```

### 'peer-disconnected'

Emitted when peer disconnects.

```javascript
mesh.on('peer-disconnected', ({ peerId }) => {
  console.log(`Peer disconnected: ${peerId}`);
});
```

### 'route-changed'

Emitted when route changes.

```javascript
mesh.on('route-changed', ({ destination, route }) => {
  console.log(`Route to ${destination} changed`);
});
```

### 'route-failover'

Emitted when route failover occurs.

```javascript
mesh.on('route-failover', ({ destination, oldRoute, newRoute }) => {
  console.log(`Route failover to ${destination}`);
});
```

### 'message'

Emitted when message is received.

```javascript
mesh.on('message', ({ peerId, message }) => {
  console.log(`Message from ${peerId}:`, message);
});
```

## Additional Resources

- [LZ4 Compression](https://github.com/lz4/lz4)
- [Mesh Networking](https://en.wikipedia.org/wiki/Mesh_networking)
- [Routing Algorithms](https://en.wikipedia.org/wiki/Routing)

