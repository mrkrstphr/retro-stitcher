import path from 'node:path';
import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

// Separate from vite.config.js so tests skip the React Router plugin and the
// catalog plugin, which would rewrite public/catalog.json on startup.
export default defineConfig({
  plugins: [tsconfigPaths()],
  resolve: {
    alias: {
      '~': path.resolve(import.meta.dirname, 'app/'),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'scripts',
          include: ['bin/**/*.test.js'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'app',
          include: ['app/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['./vitest.setup.ts'],
        },
      },
    ],
  },
});
