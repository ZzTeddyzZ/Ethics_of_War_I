import { defineConfig } from 'vite';

export default defineConfig({
  resolve: {
    dedupe: ['@babylonjs/core', '@babylonjs/havok'],
  },
  server: {
    host: true,
    allowedHosts: true,
  },
  preview: {
    host: true,
    allowedHosts: true,
  },
  build: {
    target: 'es2022',
  },
});
