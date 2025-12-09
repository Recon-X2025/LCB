# LAN Cluster Mode

Local Cloud in a Box supports LAN cluster mode for distributed operation across multiple nodes.

## Features

- **Node Discovery**: Automatic discovery via UDP multicast beacons
- **Leader Election**: Raft-like consensus for leader selection
- **Gossip Protocol**: Metadata synchronization between nodes
- **Replication**: Configurable replication factor for KV, queues, and functions

## Configuration

Enable cluster mode in `config.json`:

```json
{
  "cluster": {
    "enabled": true,
    "replicationFactor": 3,
    "multicastPort": 8888,
    "clusterPort": 8889
  }
}
```

## Usage

### Starting a Cluster Node

1. Enable cluster in `config.json`
2. Start the backend server:
   ```bash
   pnpm start
   ```

### Joining a Cluster

**Via CLI:**
```bash
node src/cli.js join 192.168.1.100
# or with port
node src/cli.js join 192.168.1.100:8889
```

**Via API:**
```bash
curl -X POST http://localhost:3001/api/cluster/join \
  -H "Content-Type: application/json" \
  -d '{"address": "192.168.1.100"}'
```

**Via Dashboard:**
- Navigate to `/cluster` page
- Enter the target node IP address
- Click "Join"

## How It Works

### Node Discovery
- Nodes broadcast UDP multicast beacons every 3 seconds
- Other nodes receive beacons and maintain a list of discovered nodes
- Nodes timeout after 10 seconds of no beacons

### Leader Election
- Uses Raft-like algorithm for consensus
- Lowest nodeId becomes leader (deterministic)
- Leader sends heartbeats every 2 seconds
- Followers start election if no heartbeat received

### Gossip Protocol
- Nodes exchange metadata via gossip messages every 5 seconds
- Vector clocks track versions for conflict resolution
- Eventual consistency across cluster

### Replication
- Replication factor configurable (default: 3)
- Hash-based key distribution across nodes
- Automatic replication on write operations
- Read from replicas if local read fails

## API Endpoints

- `GET /api/cluster/status` - Get cluster status
- `POST /api/cluster/join` - Join cluster at address
- `POST /api/cluster/replicate/put` - Internal replication endpoint
- `GET /api/cluster/replicate/get` - Internal replication endpoint
- `POST /api/cluster/replicate/delete` - Internal replication endpoint

## Dashboard

Access the cluster dashboard at `/cluster` to:
- View cluster status and node information
- See discovered nodes
- Join clusters via UI
- Monitor gossip status and vector clocks

## Notes

- Cluster mode requires nodes to be on the same LAN
- Multicast must be enabled on the network
- Replication factor should be less than or equal to number of nodes
- Leader election is deterministic based on nodeId

