import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5173, proxy: { '/socket.io': { target: 'http://localhost:4000', ws: true } } },
  build: { target: 'es2019', chunkSizeWarningLimit: 800 },
});
