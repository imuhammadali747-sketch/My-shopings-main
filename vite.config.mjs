import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDirectory = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.join(rootDirectory, 'react'),
  publicDir: path.join(rootDirectory, 'react', 'public'),
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3000'
    },
    fs: {
      allow: [rootDirectory]
    }
  },
  build: {
    outDir: path.join(rootDirectory, 'dist'),
    emptyOutDir: true
  }
});
