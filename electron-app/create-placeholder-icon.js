// Simple script to create a placeholder icon
// Run with: node create-placeholder-icon.js

const fs = require('fs');
const path = require('path');

// Create a minimal valid PNG (1x1 transparent pixel)
// This is a base64-encoded minimal PNG
const minimalPNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const iconPath = path.join(__dirname, 'assets', 'icon.png');

// Create assets directory if it doesn't exist
const assetsDir = path.dirname(iconPath);
if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

fs.writeFileSync(iconPath, minimalPNG);
console.log('Created placeholder icon.png at:', iconPath);
console.log('Note: Replace this with a proper 512x512 icon before building installers');
