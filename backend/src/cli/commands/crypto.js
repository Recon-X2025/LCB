/**
 * Encryption/Decryption Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { readFile, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { AESEncryption } from '../../crypto/AESEncryption.js';
import { KeyStorage } from '../../crypto/KeyStorage.js';
import { logger } from '../utils/logger.js';

export function registerCryptoCommands(program) {
  // Encrypt file
  program
    .command('encrypt <file>')
    .description('Encrypt a file')
    .requiredOption('-o, --out <file>', 'Output file path')
    .action(async (file, options) => {
      try {
        if (!existsSync(file)) {
          logger.error(`✗ File not found: ${file}`);
          process.exit(1);
        }

        logger.info(`Encrypting file: ${file}...`);

        // Initialize key storage
        const keyStorage = new KeyStorage();
        await keyStorage.initialize();
        const encryptionKey = await keyStorage.getEncryptionKey('cli-encryption');
        const encryption = new AESEncryption(encryptionKey);

        // Read file
        const data = await readFile(file, 'utf-8');

        // Encrypt
        const encrypted = encryption.encryptToString(data);

        // Write encrypted file
        await writeFile(options.out, encrypted, 'utf-8');

        logger.success(`✓ File encrypted: ${options.out}`);
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error encrypting file: ${err.message}`);
        process.exit(1);
      }
    });

  // Decrypt file
  program
    .command('decrypt <file>')
    .description('Decrypt a file')
    .requiredOption('-o, --out <file>', 'Output file path')
    .action(async (file, options) => {
      try {
        if (!existsSync(file)) {
          logger.error(`✗ File not found: ${file}`);
          process.exit(1);
        }

        logger.info(`Decrypting file: ${file}...`);

        // Initialize key storage
        const keyStorage = new KeyStorage();
        await keyStorage.initialize();
        const encryptionKey = await keyStorage.getEncryptionKey('cli-encryption');
        const encryption = new AESEncryption(encryptionKey);

        // Read encrypted file
        const encrypted = await readFile(file, 'utf-8');

        // Decrypt
        const decrypted = encryption.decrypt(encrypted);

        // Write decrypted file
        await writeFile(options.out, typeof decrypted === 'string' ? decrypted : JSON.stringify(decrypted, null, 2), 'utf-8');

        logger.success(`✓ File decrypted: ${options.out}`);
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error decrypting file: ${err.message}`);
        process.exit(1);
      }
    });
}

