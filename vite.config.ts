import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const base = process.env.VITE_BASE || env.VITE_BASE || '/';

  return {
    base,
    plugins: [react()],
    server: {
      port: 5173,
      host: '127.0.0.1',
    },
    preview: {
      port: 4173,
      host: '127.0.0.1',
    },
    build: {
      target: 'es2022',
      cssCodeSplit: true,
      sourcemap: false,
      // Three.js is intentionally bundled for the live 3D studio (~238 kB gzip).
      chunkSizeWarningLimit: 1000,
    },
  };
});
