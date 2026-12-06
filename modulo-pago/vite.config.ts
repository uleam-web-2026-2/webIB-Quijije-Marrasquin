import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const raiz = import.meta.dirname;
const originsPermitidos = [
  'http://127.0.0.1:4173',
  'http://localhost:4173',
  'http://localhost:5173',
];

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 4174,
    strictPort: true,
    cors: { origin: originsPermitidos },
  },
  preview: {
    host: '127.0.0.1',
    port: 4174,
    strictPort: true,
    cors: { origin: originsPermitidos },
  },
  build: {
    rollupOptions: {
      input: {
        index: resolve(raiz, 'index.html'),
        'modulo-pago': resolve(raiz, 'src/modulo-pago.ts'),
      },
      output: {
        entryFileNames: '[name].js',
      },
    },
  },
});
