import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// BASE_PATH is the URL prefix the site is served from, with trailing slash
// (e.g. "/cyber-pulse/" for a GitHub Pages project site). Unset means relative
// paths, which work at a domain root, in any sub-folder, and on static file hosts.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: env.BASE_PATH || './',
    plugins: [react()],
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 900,
    },
  };
});
