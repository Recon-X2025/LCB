/**
 * Electron Builder Configuration
 * Generates installers for macOS, Windows, and Linux
 */

export default {
  appId: 'com.localcloud.box',
  productName: 'Local Cloud in a Box',
  copyright: 'Copyright © 2024',
  
  directories: {
    output: 'dist',
    buildResources: 'build'
  },
  
  files: [
    'electron/**/*',
    'backend/**/*',
    'frontend/dist/**/*',
    'package.json',
    '!**/node_modules/**/*',
    '!**/*.test.js',
    '!**/*.spec.js'
  ],
  
  extraResources: [
    {
      from: 'backend',
      to: 'backend',
      filter: ['**/*', '!**/node_modules/**/*']
    }
  ],
  
  mac: {
    category: 'public.app-category.developer-tools',
    target: [
      {
        target: 'dmg',
        arch: ['x64', 'arm64']
      },
      {
        target: 'zip',
        arch: ['x64', 'arm64']
      }
    ],
    icon: 'build/icon.icns',
    hardenedRuntime: true,
    gatekeeperAssess: false,
    entitlements: 'build/entitlements.mac.plist',
    entitlementsInherit: 'build/entitlements.mac.plist'
  },
  
  win: {
    target: [
      {
        target: 'nsis',
        arch: ['x64']
      },
      {
        target: 'portable',
        arch: ['x64']
      }
    ],
    icon: 'build/icon.ico',
    publisherName: 'Local Cloud',
    verifyUpdateCodeSignature: false
  },
  
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'Local Cloud in a Box'
  },
  
  linux: {
    target: [
      {
        target: 'AppImage',
        arch: ['x64']
      },
      {
        target: 'deb',
        arch: ['x64']
      }
    ],
    category: 'Development',
    icon: 'build/icon.png',
    desktop: {
      Name: 'Local Cloud in a Box',
      Comment: 'Local cloud platform',
      Categories: 'Development;'
    }
  },
  
  appImage: {
    artifactName: '${productName}-${version}-${arch}.${ext}'
  },
  
  deb: {
    depends: ['nodejs']
  },
  
  publish: null
};

