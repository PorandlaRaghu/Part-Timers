import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '../frontend');
const frontendModules = path.resolve(frontendRoot, 'node_modules');

// Load Vite & React plugin from ../frontend/node_modules so no duplicate install is needed
const { defineConfig } = await import(
  pathToFileURL(path.resolve(frontendModules, 'vite/dist/node/index.js')).href
);
const { default: react } = await import(
  pathToFileURL(path.resolve(frontendModules, '@vitejs/plugin-react/dist/index.js')).href
);

export default defineConfig({
  root: __dirname,
  plugins: [react()],
  resolve: {
    alias: {
      '@frontend': path.resolve(frontendRoot, 'src'),
      react: path.resolve(frontendModules, 'react'),
      'react-dom': path.resolve(frontendModules, 'react-dom'),
      'react-router-dom': path.resolve(frontendModules, 'react-router-dom'),
    },
    dedupe: ['react', 'react-dom', 'react-router-dom'],
  },
  css: {
    postcss: path.resolve(__dirname, 'postcss.config.js'),
  },
  server: {
    host: '127.0.0.1',
    port: 5174,
    fs: {
      allow: [__dirname, frontendRoot],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:8000',
        ws: true,
      },
      '/uploads': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
  },
});
