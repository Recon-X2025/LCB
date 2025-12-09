/**
 * Service Mesh Management Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';

export function registerMeshCommands(program) {
  const meshCmd = program
    .command('mesh')
    .description('Service mesh operations');

  // List services
  meshCmd
    .command('services')
    .description('List services in the mesh')
    .option('--tenant <tenant>', 'Filter by tenant')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const params = new URLSearchParams();
        if (options.tenant) params.append('tenant', options.tenant);

        const response = await apiRequest('GET', `/api/mesh/services?${params.toString()}`);

        if (options.json) {
          console.log(JSON.stringify(response.services || [], null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n🌐 Service Mesh Services\n'));

        if (response.services && response.services.length > 0) {
          for (const service of response.services) {
            console.log(`  ${service.fqdn}`);
            console.log(`    Service ID: ${service.serviceId}`);
            console.log(`    Tenant: ${service.tenant}`);
            console.log(`    Address: ${service.address}:${service.port}`);
            if (service.metadata && Object.keys(service.metadata).length > 0) {
              console.log(`    Metadata: ${JSON.stringify(service.metadata)}`);
            }
          }
        } else {
          console.log(chalk.gray('  No services registered'));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error listing services: ${err.message}`);
        process.exit(1);
      }
    });

  // List routes
  meshCmd
    .command('routes')
    .description('List routing table entries')
    .option('--source <source>', 'Filter by source service')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const params = new URLSearchParams();
        if (options.source) params.append('source', options.source);

        const response = await apiRequest('GET', `/api/mesh/routes?${params.toString()}`);

        if (options.json) {
          console.log(JSON.stringify(response.routes || [], null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n🛣️  Routing Table\n'));

        if (response.routes && response.routes.length > 0) {
          for (const route of response.routes) {
            console.log(`  ${route.id}`);
            console.log(`    Source: ${route.source}`);
            console.log(`    Destination: ${route.destination}`);
            console.log(`    Method: ${route.method}`);
            console.log(`    Path: ${route.path}`);
            console.log(`    Priority: ${route.priority}`);
            console.log(`    Enabled: ${route.enabled ? 'Yes' : 'No'}`);
          }
        } else {
          console.log(chalk.gray('  No routes configured'));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error listing routes: ${err.message}`);
        process.exit(1);
      }
    });

  // Get mesh status
  meshCmd
    .command('status')
    .description('Show service mesh status')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const response = await apiRequest('GET', '/api/mesh/status');

        if (options.json) {
          console.log(JSON.stringify(response, null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n🌐 Service Mesh Status\n'));
        console.log(`  Services: ${response.services || 0}`);
        console.log(`  Routes: ${response.routes || 0}`);
        console.log(`  ACL Rules: ${response.aclRules || 0}`);
        console.log(`  Certificates: ${response.certificates || 0}`);

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error getting mesh status: ${err.message}`);
        process.exit(1);
      }
    });

  // Resolve DNS
  meshCmd
    .command('resolve <fqdn>')
    .description('Resolve a DNS name in the mesh')
    .action(async (fqdn) => {
      try {
        const response = await apiRequest('GET', `/api/mesh/dns/resolve?fqdn=${encodeURIComponent(fqdn)}`);

        console.log(chalk.blue(`\n🔍 DNS Resolution: ${fqdn}\n`));
        console.log(`  Address: ${response.address}:${response.port}`);
        console.log(`  Service ID: ${response.serviceId}`);
        console.log(`  Tenant: ${response.tenant}`);

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error resolving DNS: ${err.message}`);
        process.exit(1);
      }
    });
}

