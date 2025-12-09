import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'tests/',
        '**/*.config.js',
        '**/main.jsx',
        '**/App.jsx',
      ],
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 65,
        statements: 70,
      },
    },
    include: ['**/*.test.jsx', '**/*.test.js', '**/*.spec.jsx', '**/*.spec.js'],
    exclude: ['node_modules', 'dist'],
    setupFiles: ['./tests/setup.js'],
  },
});

