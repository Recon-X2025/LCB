/**
 * Edge Networking Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';

export function registerEdgeCommands(program) {
  const edgeCmd = program
    .command('edge')
    .description('Edge networking operations');

  // Get status
  edgeCmd
    .command('status')
    .description('Show edge networking status')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const response = await apiRequest('GET', '/api/edge/status');

        if (options.json) {
          console.log(JSON.stringify(response.status, null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n🌐 Edge Networking Status\n'));
        const status = response.status;
        console.log(`  Node ID: ${status.nodeId}`);
        console.log(`  Port: ${status.port}`);
        console.log(`  Connected Peers: ${status.connectedPeers}`);
        console.log(`  Known Peers: ${status.knownPeers}`);
        console.log(`  Server Running: ${status.serverRunning ? 'Yes' : 'No'}`);

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error getting status: ${err.message}`);
        process.exit(1);
      }
    });

  // Connect to peer
  edgeCmd
    .command('connect <address>')
    .description('Connect to a peer node')
    .option('-p, --port <port>', 'Peer port', '8890')
    .option('--peer-id <peerId>', 'Peer ID')
    .action(async (address, options) => {
      try {
        const response = await apiRequest('POST', '/api/edge/connect', {
          address,
          port: parseInt(options.port) || 8890,
          peerId: options.peerId
        });

        if (response.connected) {
          logger.success(`✓ Connected to peer: ${response.peerId}`);
          console.log(`  Method: ${response.method || 'direct'}`);
        } else {
          logger.error('✗ Connection failed');
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error connecting: ${err.message}`);
        process.exit(1);
      }
    });

  // List peers
  edgeCmd
    .command('peers')
    .description('List known peers')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const response = await apiRequest('GET', '/api/edge/peers');

        if (options.json) {
          console.log(JSON.stringify(response.peers || [], null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n👥 Known Peers\n'));

        if (response.peers && response.peers.length > 0) {
          for (const peer of response.peers) {
            console.log(`  ${peer.id}`);
            console.log(`    Address: ${peer.address}:${peer.port || 'N/A'}`);
            console.log(`    Connected: ${peer.connected ? 'Yes' : 'No'}`);
            if (peer.connectedAt) {
              console.log(`    Connected At: ${new Date(peer.connectedAt).toLocaleString()}`);
            }
            console.log('');
          }
        } else {
          console.log(chalk.gray('  No peers known'));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error listing peers: ${err.message}`);
        process.exit(1);
      }
    });

  // Announce node
  edgeCmd
    .command('announce')
    .description('Announce this node to the network')
    .option('-a, --address <address>', 'Node address', 'localhost')
    .option('-c, --capabilities <capabilities>', 'Comma-separated capabilities')
    .action(async (options) => {
      try {
        const capabilities = options.capabilities 
          ? options.capabilities.split(',').map(c => c.trim())
          : [];

        const response = await apiRequest('POST', '/api/edge/announce', {
          address: options.address,
          capabilities
        });

        logger.success('✓ Node announced');
        console.log(`  Node ID: ${response.announcement.nodeId}`);
        console.log(`  Address: ${response.announcement.address}:${response.announcement.port}`);

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error announcing: ${err.message}`);
        process.exit(1);
      }
    });
}

