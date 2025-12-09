/**
 * SSO Commands
 * Phase 69: Enterprise SSO & Identity Management
 */

import { logger } from '../utils/logger.js';
import chalk from 'chalk';

export function registerSSOCommands(program) {
  const ssoCmd = program.command('sso').description('SSO management');
  
  ssoCmd.command('register-saml').option('-i, --id <id>', 'Provider ID').option('-n, --name <name>', 'Provider name').option('-e, --entity-id <entityId>', 'Entity ID').option('-u, --sso-url <url>', 'SSO URL').action(async (options) => {
    try {
      const { getSSOManager } = await import('../../auth/sso/SSOManager.js');
      const sso = getSSOManager();
      await sso.initialize();
      const provider = await sso.registerSAMLProvider({
        id: options.id,
        name: options.name,
        entityId: options.entityId,
        ssoUrl: options.ssoUrl
      });
      logger.success(`✓ SAML provider registered: ${provider.id}`);
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  ssoCmd.command('register-oidc').option('-i, --id <id>', 'Provider ID').option('-n, --name <name>', 'Provider name').option('-i2, --issuer <issuer>', 'Issuer URL').option('-c, --client-id <clientId>', 'Client ID').action(async (options) => {
    try {
      const { getSSOManager } = await import('../../auth/sso/SSOManager.js');
      const sso = getSSOManager();
      await sso.initialize();
      const provider = await sso.registerOIDCProvider({
        id: options.id,
        name: options.name,
        issuer: options.issuer,
        clientId: options.clientId
      });
      logger.success(`✓ OIDC provider registered: ${provider.id}`);
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  ssoCmd.command('list').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getSSOManager } = await import('../../auth/sso/SSOManager.js');
      const sso = getSSOManager();
      await sso.initialize();
      const providers = await sso.listProviders();
      if (options.json) {
        console.log(JSON.stringify(providers, null, 2));
      } else {
        console.log(chalk.blue(`\nSSO Providers (${providers.length})\n`));
        for (const provider of providers) {
          console.log(`${provider.id}: ${provider.name} (${provider.type})`);
        }
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
}

