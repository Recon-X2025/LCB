# Edge Networking Stack

## Overview

The Edge Networking Stack provides a modular networking layer for Local Cloud in a Box that enables LAN and intermittent-WAN operation between nodes, NAT traversal, and optional encrypted relay.

## Architecture

### Components

1. **EdgeNetworking** - Main networking manager
   - Node announcement and discovery
   - Peer connection management
   - Encrypted channel establishment

2. **ConnectionManager** - Connection lifecycle management
   - Retry logic with exponential backoff
   - Circuit breaker pattern
   - Connection state tracking

3. **NATHelper** - NAT traversal (STUN-like)
   - Simulated NAT punchthrough for local-only operation
   - Public endpoint discovery
   - Hole punching coordination

4. **RelayStub** - TURN-like relay (optional)
   - Relay server connection
   - Relayed connection establishment
   - Fallback when direct/NAT fails

5. **PeerEncryption** - Encrypted peer channels
   - TLS-over-TCP encryption
   - Handshake signing and verification
   - Message encryption/decryption

## Features

### NAT Traversal

The NAT Helper implements STUN-like functionality for discovering public endpoints and coordinating NAT punchthrough:

- **Local-only simulation**: For development/testing, uses local addresses
- **Public endpoint discovery**: In production, would use STUN servers
- **Hole punching**: Coordinates simultaneous connection attempts

### Encrypted Channels

Peer connections use TLS-over-TCP for encryption:

- **TLS handshake**: Secure connection establishment
- **Certificate management**: Self-signed certificates for development
- **Message encryption**: All peer-to-peer messages encrypted

### Connection Management

The Connection Manager provides:

- **Retry logic**: Automatic retries with exponential backoff
- **Circuit breaker**: Prevents repeated failures from overwhelming system
- **Connection pooling**: Reuses connections when possible

## Configuration

### Environment Variables

- `EDGE_NETWORKING_PORT` - Port for edge networking server (default: 8890)
- `EDGE_NETWORKING_NODE_ID` - Node identifier (auto-generated if not set)
- `EDGE_MAX_RETRIES` - Maximum connection retry attempts (default: 3)
- `EDGE_BASE_BACKOFF` - Base backoff time in ms (default: 1000)
- `EDGE_CIRCUIT_BREAKER_THRESHOLD` - Failures before opening circuit (default: 5)
- `EDGE_CIRCUIT_BREAKER_TIMEOUT` - Circuit breaker timeout in ms (default: 30000)

### Config Keys

```json
{
  "edge": {
    "enabled": true,
    "port": 8890,
    "nodeId": "auto-generated",
    "maxRetries": 3,
    "baseBackoff": 1000,
    "circuitBreakerThreshold": 5,
    "circuitBreakerTimeout": 30000
  }
}
```

## API Endpoints

### POST /api/edge/announce

Announce node metadata to the network.

**Request Body:**
```json
{
  "address": "192.168.1.100",
  "capabilities": ["storage", "compute"],
  "metadata": {
    "region": "us-east"
  }
}
```

**Response:**
```json
{
  "announcement": {
    "nodeId": "node-123",
    "address": "192.168.1.100",
    "port": 8890,
    "capabilities": ["storage", "compute"],
    "announcedAt": "2024-01-01T00:00:00.000Z"
  }
}
```

### GET /api/edge/peers

List known peers.

**Response:**
```json
{
  "peers": [
    {
      "id": "node-2",
      "address": "192.168.1.101",
      "port": 8890,
      "connected": true,
      "connectedAt": "2024-01-01T00:00:00.000Z"
    }
  ]
}
```

### POST /api/edge/connect

Connect to a peer node.

**Request Body:**
```json
{
  "address": "192.168.1.101",
  "port": 8890,
  "peerId": "node-2"
}
```

**Response:**
```json
{
  "connected": true,
  "peerId": "node-2",
  "method": "direct"
}
```

### GET /api/edge/status

Get edge networking status.

**Response:**
```json
{
  "status": {
    "nodeId": "node-1",
    "port": 8890,
    "connectedPeers": 2,
    "knownPeers": 3,
    "serverRunning": true
  }
}
```

## CLI Commands

### localcloud edge status

Show edge networking status.

```bash
localcloud edge status
```

### localcloud edge connect <address>

Connect to a peer node.

```bash
localcloud edge connect 192.168.1.101 --port 8890
```

### localcloud edge peers

List known peers.

```bash
localcloud edge peers
```

### localcloud edge announce

Announce this node to the network.

```bash
localcloud edge announce --address 192.168.1.100
```

## Failure Modes

### Connection Failures

1. **Direct connection fails**: System attempts NAT punchthrough
2. **NAT punchthrough fails**: System attempts relay connection
3. **All methods fail**: Connection manager retries with backoff
4. **Circuit breaker opens**: After threshold failures, stops attempting

### Network Partitions

- **Intermittent connectivity**: Connection manager handles reconnection
- **Long partitions**: Circuit breaker prevents resource exhaustion
- **Recovery**: Circuit breaker allows retry after timeout

### NAT Traversal Failures

- **Symmetric NAT**: May require relay fallback
- **Firewall blocking**: Relay is only option
- **No STUN servers**: Falls back to relay or fails gracefully

## Security Considerations

### Encryption

- **TLS-over-TCP**: All peer connections encrypted
- **Handshake verification**: Prevents MITM attacks
- **Certificate management**: Self-signed for development, CA-signed for production

### Authentication

- **Node identity**: Verified through handshake signatures
- **Peer validation**: Only trusted peers accepted
- **Tenant isolation**: Policies can restrict peer connections

## Performance

### Connection Establishment

- **Direct connection**: < 100ms on LAN
- **NAT punchthrough**: 500ms - 2s depending on NAT type
- **Relay connection**: 1s - 3s depending on relay latency

### Retry Behavior

- **Exponential backoff**: Prevents network flooding
- **Circuit breaker**: Prevents resource exhaustion
- **Connection pooling**: Reuses established connections

## Testing

### Unit Tests

- Connection manager retry logic
- Circuit breaker behavior
- Encryption/decryption
- NAT helper simulation

### Integration Tests

- Two-node peer discovery
- Handshake within 2s on loopback
- Connection lifecycle
- Failure recovery

## Future Enhancements

1. **Real STUN/TURN servers**: Production NAT traversal
2. **Noise protocol**: Alternative to TLS for lower overhead
3. **Mesh networking**: Multi-hop routing
4. **Bandwidth optimization**: Compression and deduplication
5. **Quality metrics**: Connection quality monitoring

