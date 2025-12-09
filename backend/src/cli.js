#!/usr/bin/env node

/**
 * CLI for Local Cloud in a Box
 * Supports: 
 *   - localcloud join <address>
 *   - localcloud plugin install <path>
 *   - localcloud encrypt <file>
 *   - localcloud decrypt <file>
 */

import { initializeCluster } from './cluster/ClusterManager.js';
import { installPlugin } from './plugins/PluginInstaller.js';
import { AESEncryption } from './crypto/AESEncryption.js';
import { KeyStorage } from './crypto/KeyStorage.js';
import { readFile, writeFile } from 'fs/promises';
import { existsSync } from 'fs';

async function main() {
  if (command === 'join' && subcommand) {
    console.log(`Joining cluster at ${subcommand}...`);
    
    // Parse address (can be IP or IP:port)
    const [host, port] = subcommand.includes(':') 
      ? subcommand.split(':') 
      : [subcommand, 8889];
    
    // Initialize cluster with join target
    const cluster = await initializeCluster({
      nodeId: `node-${Date.now()}`,
      port: 3001,
      clusterPort: 8889,
      joinTarget: { host, port }
    });
    
    console.log('✓ Cluster join initiated');
    console.log('Node ID:', cluster.nodeId);
    console.log('Discovery will find other nodes via multicast...');
    
    // Keep process alive
    process.on('SIGINT', async () => {
      console.log('\nShutting down...');
      await cluster.stop();
      process.exit(0);
    });
    
    // Keep running
    setInterval(() => {
      const status = cluster.getClusterStatus();
      console.log(`\n[Cluster Status] Nodes: ${status.nodes}, Leader: ${status.leader}, IsLeader: ${status.isLeader}`);
    }, 10000);
    
  } else if (command === 'plugin' && subcommand === 'install' && arg) {
    console.log(`Installing plugin from ${arg}...`);
    
    try {
      await installPlugin(arg);
      console.log('✓ Plugin installed successfully');
      console.log('Restart the server to load the plugin');
    } catch (err) {
      console.error('✗ Failed to install plugin:', err.message);
      process.exit(1);
    }
    
  } else if (command === 'encrypt' && subcommand) {
    console.log(`Encrypting file: ${subcommand}...`);
    
    try {
      if (!existsSync(subcommand)) {
        throw new Error(`File not found: ${subcommand}`);
      }

      // Initialize key storage
      const keyStorage = new KeyStorage();
      await keyStorage.initialize();
      const encryptionKey = await keyStorage.getEncryptionKey('cli-encryption');
      const encryption = new AESEncryption(encryptionKey);

      // Read file
      const data = await readFile(subcommand, 'utf-8');
      
      // Encrypt
      const encrypted = encryption.encryptToString(data);
      
      // Write encrypted file
      const outputPath = `${subcommand}.encrypted`;
      await writeFile(outputPath, encrypted, 'utf-8');
      
      console.log(`✓ File encrypted: ${outputPath}`);
    } catch (err) {
      console.error('✗ Failed to encrypt file:', err.message);
      process.exit(1);
    }
    
  } else if (command === 'decrypt' && subcommand) {
    console.log(`Decrypting file: ${subcommand}...`);
    
    try {
      if (!existsSync(subcommand)) {
        throw new Error(`File not found: ${subcommand}`);
      }

      // Initialize key storage
      const keyStorage = new KeyStorage();
      await keyStorage.initialize();
      const encryptionKey = await keyStorage.getEncryptionKey('cli-encryption');
      const encryption = new AESEncryption(encryptionKey);

      // Read encrypted file
      const encrypted = await readFile(subcommand, 'utf-8');
      
      // Decrypt
      const decrypted = encryption.decrypt(encrypted);
      
      // Determine output path
      let outputPath = subcommand.replace(/\.encrypted$/, '');
      if (outputPath === subcommand) {
        outputPath = `${subcommand}.decrypted`;
      }
      
      // Write decrypted file
      await writeFile(outputPath, typeof decrypted === 'string' ? decrypted : JSON.stringify(decrypted, null, 2), 'utf-8');
      
      console.log(`✓ File decrypted: ${outputPath}`);
    } catch (err) {
      console.error('✗ Failed to decrypt file:', err.message);
      process.exit(1);
    }
    
  } else {
    console.log('Usage:');
    console.log('  Cluster:');
    console.log('    node src/cli.js join <ip-address>');
    console.log('    node src/cli.js join 192.168.1.100');
    console.log('');
    console.log('  Plugins:');
    console.log('    node src/cli.js plugin install <path>');
    console.log('    node src/cli.js plugin install ./plugin.zip');
    console.log('');
    console.log('  Encryption:');
    console.log('    node src/cli.js encrypt <file>');
    console.log('    node src/cli.js decrypt <file.encrypted>');
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

