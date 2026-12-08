import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  server: { watch: { usePolling: true } },
  optimizeDeps: { include: ['gifenc/dist/gifenc.esm.js'] },
});
