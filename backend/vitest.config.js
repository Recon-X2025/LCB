import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'tests/',
        '**/*.config.js',
        '**/index.js',
      ],
    },
    // Internal V1 test surface. The remaining legacy Mocha suites and tests for
    // deferred modules (AI/model testing, notebooks, tenancy billing, federation,
    // edge and marketplace features) are intentionally not run in this suite
    // until they are migrated and brought into the supported product scope.
    include: [
      'tests/api.test.js',
      'tests/auth/**/*.test.js',
      'tests/storage.test.js',
      'tests/local-kv-key-encoding.test.js',
      'tests/policy-engine.v1.test.js',
      'tests/policy-enforcement.v1.test.js',
      'tests/multi-language-runtime.test.js',
    'tests/backup-manager.v1.test.js',
    'tests/service-loader.v1.test.js'
    ],
    exclude: ['node_modules', 'dist'],
    testTimeout: 10000,
  },
});

