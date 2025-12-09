#!/usr/bin/env node
/**
 * Cloud in a Box Node.js SDK Example
 */
import { LocalCloud } from '@localcloud/sdk-nodejs';

const API_URL = process.env.LOCALCLOUD_API_URL || 'http://localhost:3001/api';
const API_KEY = process.env.LOCALCLOUD_API_KEY || '';

async function main() {
  console.log('🚀 Cloud in a Box Node.js SDK Example\n');
  
  const client = new LocalCloud({
    apiUrl: API_URL,
    apiKey: API_KEY
  });
  
  try {
    // KV Store example
    console.log('📦 KV Store Example:');
    const kv = client.kvStore();
    await kv.set('example-key', { message: 'Hello from Node.js SDK' });
    const value = await kv.get('example-key');
    console.log('  Set and retrieved:', value);
    
    // Queue example
    console.log('\n📬 Queue Example:');
    const queue = client.queue();
    await queue.push('example-queue', { job: 'test-job', data: 'example' });
    const message = await queue.pop('example-queue');
    console.log('  Pushed and popped:', message);
    
    // File storage example
    console.log('\n📁 File Storage Example:');
    const files = client.files();
    const testContent = Buffer.from('Test file content');
    const fileId = await files.upload(testContent, 'test.txt');
    console.log('  Uploaded file:', fileId);
    
    console.log('\n✅ All examples completed successfully!');
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

main();

