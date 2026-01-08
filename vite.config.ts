import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3004,
    open: true,
  },
  build: {
    target: 'esnext',
    sourcemap: true,
  },
});

