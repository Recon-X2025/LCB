/**
 * Plugin Signing CLI Tool
 * Signs plugin packages with RSA signature
 */

import { createSign } from 'crypto';
import { readFile, writeFile, readdir } from 'fs/promises';
import { join, dirname } from 'path';
import { createHash } from 'crypto';
import archiver from 'archiver';
import { createWriteStream, createReadStream } from 'fs';
import { Command } from 'commander';
import chalk from 'chalk';

const program = new Command();

/**
 * Generate RSA key pair for signing
 */
export async function generateKeyPair(outputPath = './keys') {
  const { generateKeyPairSync } = await import('crypto');
  const { mkdir } = await import('fs/promises');
  
  await mkdir(outputPath, { recursive: true });
  
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem'
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem'
    }
  });
  
  await writeFile(join(outputPath, 'private.pem'), privateKey, 'utf-8');
  await writeFile(join(outputPath, 'public.pem'), publicKey, 'utf-8');
  
  console.log(chalk.green('✓ Key pair generated:'));
  console.log(`  Private key: ${join(outputPath, 'private.pem')}`);
  console.log(`  Public key: ${join(outputPath, 'public.pem')}`);
  
  return { publicKey, privateKey };
}

/**
 * Calculate file checksums
 */
async function calculateChecksums(pluginDir) {
  const checksums = {};
  const files = await getAllFiles(pluginDir);
  
  for (const file of files) {
    const content = await readFile(file, 'utf-8');
    const hash = createHash('sha256').update(content).digest('hex');
    const relativePath = file.replace(pluginDir + '/', '');
    checksums[relativePath] = hash;
  }
  
  return checksums;
}

/**
 * Get all files recursively
 */
async function getAllFiles(dir, fileList = []) {
  const files = await readdir(dir, { withFileTypes: true });
  
  for (const file of files) {
    const filePath = join(dir, file.name);
    if (file.isDirectory()) {
      await getAllFiles(filePath, fileList);
    } else {
      fileList.push(filePath);
    }
  }
  
  return fileList;
}

/**
 * Sign plugin package
 */
export async function signPlugin(pluginDir, privateKeyPath, outputPath) {
  try {
    // Read manifest
    const manifestPath = join(pluginDir, 'manifest.json');
    const manifest = JSON.parse(await readFile(manifestPath, 'utf-8'));
    
    // Calculate checksums
    const checksums = await calculateChecksums(pluginDir);
    
    // Create signature payload
    const payload = {
      manifest: manifest,
      checksums: checksums,
      timestamp: new Date().toISOString()
    };
    
    const payloadJson = JSON.stringify(payload, null, 2);
    
    // Read private key
    const privateKey = await readFile(privateKeyPath, 'utf-8');
    
    // Sign payload
    const sign = createSign('RSA-SHA256');
    sign.update(payloadJson);
    sign.end();
    const signature = sign.sign(privateKey, 'base64');
    
    // Create signature file
    const signatureData = {
      algorithm: 'RSA-SHA256',
      signature: signature,
      timestamp: payload.timestamp,
      signer: 'marketplace.localcloud.io',
      payloadHash: createHash('sha256').update(payloadJson).digest('hex')
    };
    
    // Create package
    const packageName = `${manifest.id}-${manifest.version}.lcpkg`;
    const packagePath = outputPath || join(dirname(pluginDir), packageName);
    
    await createPackage(pluginDir, packagePath, signatureData);
    
    console.log(chalk.green(`✓ Plugin signed: ${packagePath}`));
    return packagePath;
  } catch (err) {
    console.error(chalk.red(`✗ Error signing plugin: ${err.message}`));
    throw err;
  }
}

/**
 * Create .lcpkg package
 */
async function createPackage(pluginDir, outputPath, signatureData) {
  return new Promise((resolve, reject) => {
    const output = createWriteStream(outputPath);
    const archive = archiver('zip', { zlib: { level: 9 } });
    
    output.on('close', () => resolve());
    archive.on('error', reject);
    
    archive.pipe(output);
    
    // Add all files from plugin directory
    archive.directory(pluginDir, false);
    
    // Add signature file
    archive.append(JSON.stringify(signatureData, null, 2), {
      name: 'signature.sig'
    });
    
    archive.finalize();
  });
}

/**
 * Verify plugin signature
 */
export async function verifySignature(packagePath, publicKeyPath) {
  try {
    // Extract package (simplified - in production use proper ZIP extraction)
    const { extractPackage } = await import('./packageExtractor.js');
    const extracted = await extractPackage(packagePath);
    
    // Read signature
    const signatureData = JSON.parse(
      await readFile(join(extracted.path, 'signature.sig'), 'utf-8')
    );
    
    // Reconstruct payload
    const manifest = JSON.parse(
      await readFile(join(extracted.path, 'manifest.json'), 'utf-8')
    );
    const checksums = await calculateChecksums(extracted.path);
    
    const payload = {
      manifest: manifest,
      checksums: checksums,
      timestamp: signatureData.timestamp
    };
    
    const payloadJson = JSON.stringify(payload, null, 2);
    
    // Verify signature
    const { createVerify } = await import('crypto');
    const publicKey = await readFile(publicKeyPath, 'utf-8');
    
    const verify = createVerify('RSA-SHA256');
    verify.update(payloadJson);
    verify.end();
    
    const isValid = verify.verify(publicKey, signatureData.signature, 'base64');
    
    if (isValid) {
      console.log(chalk.green('✓ Signature verified'));
      return true;
    } else {
      console.error(chalk.red('✗ Signature verification failed'));
      return false;
    }
  } catch (err) {
    console.error(chalk.red(`✗ Error verifying signature: ${err.message}`));
    throw err;
  }
}

// CLI Commands
program
  .name('localcloud-plugin-sign')
  .description('Plugin signing tool for Local Cloud in a Box')
  .version('1.0.0');

program
  .command('generate-key')
  .description('Generate RSA key pair for signing')
  .option('-o, --out <path>', 'Output directory', './keys')
  .action(async (options) => {
    await generateKeyPair(options.out);
  });

program
  .command('sign')
  .description('Sign a plugin package')
  .requiredOption('-p, --package <path>', 'Plugin directory path')
  .requiredOption('-k, --key <path>', 'Private key path')
  .option('-o, --out <path>', 'Output package path')
  .action(async (options) => {
    await signPlugin(options.package, options.key, options.out);
  });

program
  .command('verify')
  .description('Verify plugin signature')
  .requiredOption('-p, --package <path>', 'Plugin package path (.lcpkg)')
  .requiredOption('-c, --cert <path>', 'Public key/certificate path')
  .action(async (options) => {
    const isValid = await verifySignature(options.package, options.cert);
    process.exit(isValid ? 0 : 1);
  });

// Run CLI if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  program.parse(process.argv);
}

export { program };

