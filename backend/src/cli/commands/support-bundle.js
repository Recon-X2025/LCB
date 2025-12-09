/**
 * Support Bundle Generator (for CLI)
 */

import { createWriteStream } from 'fs';
import { readdir, readFile, stat } from 'fs/promises';
import { join } from 'path';
import archiver from 'archiver';
import { existsSync } from 'fs';
import os from 'os';

export async function generateSupportBundle(bundlePath, options = {}) {
  const outputStream = createWriteStream(bundlePath);
  const archive = archiver('zip', { zlib: { level: 9 } });

  return new Promise((resolve, reject) => {
    outputStream.on('close', () => {
      const sizeMB = (archive.pointer() / 1024 / 1024).toFixed(2);
      if (options.verbose) {
        console.log(`Bundle size: ${sizeMB} MB`);
      }
      resolve();
    });

    archive.on('error', reject);
    archive.pipe(outputStream);

    // Collect system information
    collectSystemInfo(archive, options);
    
    // Collect logs
    collectLogs(archive, options);
    
    // Collect configuration
    collectConfig(archive, options);

    archive.finalize();
  });
}

async function collectSystemInfo(archive, options) {
  if (options.verbose) {
    console.log('Collecting system information...');
  }

  const systemInfo = {
    platform: process.platform,
    arch: process.arch,
    nodeVersion: process.version,
    osType: os.type(),
    osRelease: os.release(),
    hostname: os.hostname(),
    cpus: os.cpus().length,
    totalMemory: os.totalmem(),
    freeMemory: os.freemem(),
    uptime: os.uptime(),
    timestamp: new Date().toISOString()
  };

  archive.append(JSON.stringify(systemInfo, null, 2), {
    name: 'system-info.json'
  });
}

async function collectLogs(archive, options) {
  if (options.verbose) {
    console.log('Collecting logs...');
  }

  const logPaths = [
    './data/audit.log',
    './logs/app.log',
    './logs/error.log'
  ];

  for (const logPath of logPaths) {
    if (existsSync(logPath)) {
      try {
        const stats = await stat(logPath);
        if (stats.size < 10 * 1024 * 1024) {
          const content = await readFile(logPath, 'utf-8');
          archive.append(content, { name: `logs/${logPath.replace(/^\.\//, '')}` });
        }
      } catch (err) {
        // Ignore errors
      }
    }
  }
}

async function collectConfig(archive, options) {
  if (options.verbose) {
    console.log('Collecting configuration...');
  }

  const configPaths = [
    './config.json',
    './data/config.json'
  ];

  for (const configPath of configPaths) {
    if (existsSync(configPath)) {
      try {
        const content = await readFile(configPath, 'utf-8');
        // Redact sensitive data
        const redacted = redactSensitiveData(content);
        archive.append(redacted, { name: `config/${configPath.replace(/^\.\//, '')}` });
      } catch (err) {
        // Ignore errors
      }
    }
  }
}

function redactSensitiveData(content) {
  try {
    const data = JSON.parse(content);
    const sensitiveFields = ['password', 'secret', 'key', 'token', 'apiKey', 'privateKey'];
    
    function redactObject(obj) {
      for (const key in obj) {
        if (sensitiveFields.some(field => key.toLowerCase().includes(field))) {
          obj[key] = '[REDACTED]';
        } else if (typeof obj[key] === 'object' && obj[key] !== null) {
          redactObject(obj[key]);
        }
      }
    }
    
    redactObject(data);
    return JSON.stringify(data, null, 2);
  } catch {
    return content;
  }
}

