import { readFile, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import chalk from 'chalk';
import { basename } from 'path';
import { apiRequest } from '../utils.js';

/**
 * Storage operations
 */
export const storageCommands = {
  async createBucket(name) {
    try {
      const result = await apiRequest('POST', `/api/file-storage/buckets`, {
        name
      });
      console.log(chalk.green(`✓ Bucket '${name}' created successfully`));
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async listBuckets() {
    try {
      const result = await apiRequest('GET', `/api/file-storage/buckets`);
      const buckets = result.buckets || [];
      
      if (buckets.length === 0) {
        console.log(chalk.yellow('No buckets found'));
        return;
      }

      console.log(chalk.blue('Buckets:'));
      buckets.forEach(bucket => {
        console.log(`  • ${bucket.name}`);
      });
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async put(bucket, file) {
    if (!existsSync(file)) {
      console.error(chalk.red(`✗ File not found: ${file}`));
      process.exit(1);
    }

    try {
      const fileContent = await readFile(file);
      const fileName = basename(file);

      // For now, use a simple approach
      // In production, this would use multipart/form-data
      const result = await apiRequest('POST', `/api/file-storage/buckets/${bucket}/files`, {
        fileName,
        content: fileContent.toString('base64')
      }, {
        'Content-Type': 'application/json'
      });

      console.log(chalk.green(`✓ File '${fileName}' uploaded to bucket '${bucket}'`));
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  },

  async get(bucket, file, options) {
    try {
      const result = await apiRequest('GET', `/api/file-storage/buckets/${bucket}/files/${file}`);
      
      const outputPath = options.output || file;
      const content = Buffer.from(result.content, 'base64');
      await writeFile(outputPath, content);

      console.log(chalk.green(`✓ File '${file}' downloaded from bucket '${bucket}'`));
      console.log(chalk.gray(`  Saved to: ${outputPath}`));
    } catch (err) {
      console.error(chalk.red(`✗ Error: ${err.message}`));
      process.exit(1);
    }
  }
};


