/**
 * S3-compatible Object Store Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';
import { readFile, writeFile, createReadStream, createWriteStream } from 'fs';
import { existsSync, statSync } from 'fs';
import { basename } from 'path';
import FormData from 'form-data';
import fetch from 'node-fetch';

const API_BASE = process.env.API_BASE || 'http://localhost:3001/api';

export function registerS3Commands(program) {
  const s3Cmd = program
    .command('s3')
    .description('S3-compatible object store operations');

  // Copy (upload/download)
  s3Cmd
    .command('cp <source> <destination>')
    .description('Copy file to/from object store')
    .option('--bucket <bucket>', 'Bucket name (required for s3:// destinations)')
    .action(async (source, destination, options) => {
      try {
        const isS3Source = source.startsWith('s3://');
        const isS3Dest = destination.startsWith('s3://');

        if (isS3Source && isS3Dest) {
          logger.error('✗ Copying between S3 locations is not yet supported');
          process.exit(1);
        }

        if (isS3Source) {
          // Download from S3
          const match = source.match(/^s3:\/\/([^\/]+)\/(.+)$/);
          if (!match) {
            logger.error('✗ Invalid S3 source format. Use s3://bucket/key');
            process.exit(1);
          }

          const [, bucket, key] = match;
          logger.info(`Downloading s3://${bucket}/${key} to ${destination}...`);

          const response = await fetch(`${API_BASE}/s3/objects/${bucket}/${key}`, {
            headers: {
              'Authorization': `Bearer ${process.env.API_TOKEN || ''}`
            }
          });

          if (!response.ok) {
            throw new Error(`Download failed: ${response.statusText}`);
          }

          const arrayBuffer = await response.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          await writeFile(destination, buffer);

          logger.success(`✓ Downloaded ${buffer.length} bytes to ${destination}`);
          process.exit(0);
        } else if (isS3Dest) {
          // Upload to S3
          const match = destination.match(/^s3:\/\/([^\/]+)\/(.+)$/);
          if (!match) {
            logger.error('✗ Invalid S3 destination format. Use s3://bucket/key');
            process.exit(1);
          }

          if (!existsSync(source)) {
            logger.error(`✗ File not found: ${source}`);
            process.exit(1);
          }

          const [, bucket, key] = match;
          logger.info(`Uploading ${source} to s3://${bucket}/${key}...`);

          const fileStream = createReadStream(source);
          const form = new FormData();
          form.append('file', fileStream);

          const response = await fetch(`${API_BASE}/s3/objects/${bucket}/${key}`, {
            method: 'PUT',
            body: form,
            headers: form.getHeaders()
          });

          if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || `Upload failed: ${response.statusText}`);
          }

          const result = await response.json();
          const fileStats = statSync(source);

          logger.success(`✓ Uploaded ${fileStats.size} bytes to s3://${bucket}/${key}`);
          logger.info(`  ETag: ${result.etag}`);
          process.exit(0);
        } else {
          logger.error('✗ At least one path must be an S3 location (s3://bucket/key)');
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });

  // List objects/buckets
  s3Cmd
    .command('ls [path]')
    .description('List buckets or objects')
    .option('-r, --recursive', 'List recursively', false)
    .action(async (path, options) => {
      try {
        if (!path || path === 's3://') {
          // List buckets
          logger.info('Listing buckets...');
          const response = await apiRequest('GET', '/api/s3/buckets');

          if (response.buckets && response.buckets.length > 0) {
            console.log(chalk.blue('\n📦 Buckets\n'));
            for (const bucket of response.buckets) {
              console.log(`  ${bucket.name}`);
              console.log(`    Created: ${bucket.createdAt || 'N/A'}`);
            }
          } else {
            console.log(chalk.gray('  No buckets found'));
          }
        } else if (path.startsWith('s3://')) {
          // List objects in bucket
          const match = path.match(/^s3:\/\/([^\/]+)\/?(.*)$/);
          if (!match) {
            logger.error('✗ Invalid S3 path format. Use s3://bucket or s3://bucket/prefix');
            process.exit(1);
          }

          const [, bucket, prefix] = match;
          logger.info(`Listing objects in s3://${bucket}${prefix ? `/${prefix}` : ''}...`);

          const params = new URLSearchParams();
          if (prefix) params.append('prefix', prefix);
          if (options.recursive) params.append('maxKeys', '10000');

          const response = await apiRequest('GET', `/api/s3/objects/${bucket}?${params.toString()}`);

          if (response.objects && response.objects.length > 0) {
            console.log(chalk.blue(`\n📄 Objects in ${bucket}\n`));
            for (const obj of response.objects) {
              const size = obj.size ? `${(obj.size / 1024).toFixed(2)} KB` : 'N/A';
              console.log(`  ${obj.key}`);
              console.log(`    Size: ${size}`);
              console.log(`    Modified: ${obj.lastModified || 'N/A'}`);
            }
          } else {
            console.log(chalk.gray('  No objects found'));
          }
        } else {
          logger.error('✗ Path must be an S3 location (s3://bucket or s3://bucket/prefix)');
          process.exit(1);
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });

  // Remove object/bucket
  s3Cmd
    .command('rm <path>')
    .description('Remove object or bucket')
    .option('--recursive', 'Remove recursively', false)
    .action(async (path, options) => {
      try {
        if (!path.startsWith('s3://')) {
          logger.error('✗ Path must be an S3 location (s3://bucket/key or s3://bucket)');
          process.exit(1);
        }

        const match = path.match(/^s3:\/\/([^\/]+)\/?(.*)$/);
        if (!match) {
          logger.error('✗ Invalid S3 path format');
          process.exit(1);
        }

        const [, bucket, key] = match;

        if (!key) {
          // Delete bucket
          logger.info(`Deleting bucket: ${bucket}...`);
          const response = await apiRequest('DELETE', `/api/s3/buckets/${bucket}`);

          if (response.success !== false) {
            logger.success(`✓ Bucket ${bucket} deleted`);
            process.exit(0);
          } else {
            logger.error(`✗ Failed to delete bucket: ${response.error || 'Unknown error'}`);
            process.exit(1);
          }
        } else {
          // Delete object
          logger.info(`Deleting s3://${bucket}/${key}...`);
          const response = await apiRequest('DELETE', `/api/s3/objects/${bucket}/${key}`);

          if (response.success !== false) {
            logger.success(`✓ Object ${key} deleted from ${bucket}`);
            process.exit(0);
          } else {
            logger.error(`✗ Failed to delete object: ${response.error || 'Unknown error'}`);
            process.exit(1);
          }
        }
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });

  // Create bucket
  s3Cmd
    .command('mb <bucket>')
    .description('Create a bucket')
    .action(async (bucket) => {
      try {
        logger.info(`Creating bucket: ${bucket}...`);

        const response = await apiRequest('PUT', `/api/s3/buckets/${bucket}`);

        if (response.name) {
          logger.success(`✓ Bucket ${bucket} created`);
          process.exit(0);
        } else {
          logger.error(`✗ Failed to create bucket: ${response.error || 'Unknown error'}`);
          process.exit(1);
        }
      } catch (err) {
        logger.error(`✗ Error: ${err.message}`);
        process.exit(1);
      }
    });
}

