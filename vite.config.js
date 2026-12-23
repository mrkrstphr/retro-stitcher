import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { writeCatalog } from './bin/lib/catalog.js';

/** Keeps public/catalog.json in sync with public/patterns during dev and before each build. */
function catalog() {
  const patternsDir = path.resolve(__dirname, 'public', 'patterns');
  return {
    name: 'retro-stitcher-catalog',
    buildStart() {
      writeCatalog();
    },
    configureServer(server) {
      const regenerate = (file) => {
        if (file.startsWith(patternsDir) && file.endsWith('.json')) writeCatalog();
      };
      server.watcher.add(patternsDir);
      server.watcher.on('add', regenerate).on('change', regenerate).on('unlink', regenerate);
    },
  };
}

export default defineConfig({
  plugins: [catalog(), tailwindcss(), reactRouter(), tsconfigPaths()],
  base: '/retro-stitcher/',
  resolve: {
    alias: {
      '~': path.resolve(__dirname, 'app/'),
    },
  },
});
