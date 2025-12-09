/**
 * Package Extractor
 * Extracts .lcpkg files
 */

import { createReadStream, createWriteStream } from 'fs';
import { mkdir } from 'fs/promises';
import { join } from 'path';
import { pipeline } from 'stream/promises';
import AdmZip from 'adm-zip';

/**
 * Extract .lcpkg package
 */
export async function extractPackage(packagePath, outputDir = null) {
  const tempDir = outputDir || join(process.cwd(), 'temp', `extract-${Date.now()}`);
  await mkdir(tempDir, { recursive: true });
  
  try {
    const zip = new AdmZip(packagePath);
    zip.extractAllTo(tempDir, true);
    
    return {
      path: tempDir,
      manifest: join(tempDir, 'manifest.json'),
      signature: join(tempDir, 'signature.sig')
    };
  } catch (err) {
    throw new Error(`Failed to extract package: ${err.message}`);
  }
}

