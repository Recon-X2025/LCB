/**
 * Provisioning Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { logger } from '../utils/logger.js';
import { getProvisioningService } from '../../provisioning/ProvisioningService.js';
import { writeFile } from 'fs/promises';
import { join } from 'path';

export function registerProvisionCommands(program) {
  const provisionCmd = program
    .command('provision')
    .description('Device provisioning and onboarding');

  // Generate token
  provisionCmd
    .command('generate-token')
    .description('Generate one-time provisioning token')
    .option('-t, --ttl <duration>', 'Time to live (e.g., 1h, 30m, 2h)', '1h')
    .option('-l, --label <label>', 'Token label')
    .option('--max-uses <count>', 'Maximum uses', '1')
    .option('--allowed-ips <ips>', 'Comma-separated list of allowed IPs')
    .option('--save-qr <path>', 'Save QR code to file')
    .action(async (options) => {
      try {
        logger.info('Generating provisioning token...');

        const service = getProvisioningService();
        await service.initialize();

        // Parse TTL
        const ttl = parseTTL(options.ttl);
        if (!ttl) {
          logger.error('Invalid TTL format. Use: 1h, 30m, 2h, etc.');
          process.exit(1);
        }

        // Parse allowed IPs
        const allowedIPs = options.allowedIps ? options.allowedIps.split(',').map(ip => ip.trim()) : null;

        const result = await service.generateToken({
          ttl,
          label: options.label,
          maxUses: parseInt(options.maxUses) || 1,
          allowedIPs
        });

        console.log(chalk.green('\n✓ Provisioning token generated\n'));
        console.log(`  Token: ${result.token}`);
        console.log(`  Expires: ${result.expiresAt}`);
        console.log(`  TTL: ${result.ttl} seconds`);

        if (result.qrCode) {
          console.log(chalk.blue('\n📱 QR Code generated\n'));

          if (options.saveQr) {
            // Save QR code to file
            const qrData = result.qrCode.split(',')[1]; // Remove data URL prefix
            const buffer = Buffer.from(qrData, 'base64');
            await writeFile(options.saveQr, buffer);
            console.log(`  QR code saved to: ${options.saveQr}`);
          } else {
            // Display QR code in terminal (if supported)
            console.log('  (Use --save-qr to save QR code image)');
            console.log('  QR code data URL available in JSON output');
          }
        }

        // Output as JSON if requested
        if (options.json) {
          console.log(JSON.stringify(result, null, 2));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error generating token: ${err.message}`);
        process.exit(1);
      }
    });

  // Accept token
  provisionCmd
    .command('accept-token <token>')
    .description('Accept provisioning token and join cluster')
    .option('--node-id <id>', 'Node ID (auto-generated if not provided)')
    .option('--ip <ip>', 'Node IP address')
    .option('--save-credentials <path>', 'Save credentials to file')
    .action(async (token, options) => {
      try {
        logger.info('Accepting provisioning token...');

        const service = getProvisioningService();
        await service.initialize();

        const result = await service.acceptToken(token, {
          nodeId: options.nodeId,
          ip: options.ip
        });

        console.log(chalk.green('\n✓ Token accepted - Node provisioned\n'));
        console.log(`  Node ID: ${result.nodeId}`);
        console.log(`  Cluster endpoint: ${result.clusterEndpoint}`);
        console.log(`  Join key ID: ${result.credentials.joinKeyId}`);

        if (options.saveCredentials) {
          // Save credentials to file
          await writeFile(
            options.saveCredentials,
            JSON.stringify(result.credentials, null, 2)
          );
          console.log(`\n  Credentials saved to: ${options.saveCredentials}`);
          console.log(chalk.yellow('  ⚠ Keep credentials secure!'));
        } else {
          console.log(chalk.yellow('\n  ⚠ Credentials not saved. Use --save-credentials to persist.'));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error accepting token: ${err.message}`);
        process.exit(1);
      }
    });

  // List tokens
  provisionCmd
    .command('list-tokens')
    .description('List all provisioning tokens')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const service = getProvisioningService();
        await service.initialize();

        const tokens = await service.listTokens();

        if (options.json) {
          console.log(JSON.stringify(tokens, null, 2));
          process.exit(0);
        }

        if (tokens.length === 0) {
          console.log(chalk.yellow('No provisioning tokens found'));
          process.exit(0);
        }

        console.log(chalk.blue('\n📋 Provisioning Tokens\n'));

        for (const token of tokens) {
          const status = token.active ? chalk.green('Active') : chalk.red('Revoked');
          const used = `${token.usedCount}/${token.maxUses}`;
          const expired = new Date(token.expiresAt) < new Date() ? chalk.red(' (Expired)') : '';

          console.log(`  Token: ${token.token}`);
          if (token.label) {
            console.log(`    Label: ${token.label}`);
          }
          console.log(`    Status: ${status}${expired}`);
          console.log(`    Used: ${used}`);
          console.log(`    Expires: ${token.expiresAt}`);
          console.log('');
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error listing tokens: ${err.message}`);
        process.exit(1);
      }
    });

  // Revoke token
  provisionCmd
    .command('revoke-token <token>')
    .description('Revoke provisioning token')
    .action(async (token) => {
      try {
        const service = getProvisioningService();
        await service.initialize();

        await service.revokeToken(token);

        logger.success('Token revoked successfully');
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error revoking token: ${err.message}`);
        process.exit(1);
      }
    });
}

/**
 * Parse TTL string to milliseconds
 */
function parseTTL(ttl) {
  const match = ttl.match(/^(\d+)([hms])$/);
  if (!match) return null;

  const value = parseInt(match[1]);
  const unit = match[2];

  switch (unit) {
    case 's':
      return value * 1000;
    case 'm':
      return value * 60 * 1000;
    case 'h':
      return value * 60 * 60 * 1000;
    default:
      return null;
  }
}

