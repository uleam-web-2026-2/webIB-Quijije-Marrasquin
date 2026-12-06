import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: 'src/modulo-pago.ts',
      formats: ['es'],
      fileName: () => 'modulo-pago.js'
    }
  }
});
