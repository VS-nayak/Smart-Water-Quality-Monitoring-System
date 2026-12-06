import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react()],
    define: {
      'import.meta.env.REACT_APP_BACKEND_URL': JSON.stringify(env.REACT_APP_BACKEND_URL || env.VITE_BACKEND_URL || '')
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
      hmr: { clientPort: 443 },
      allowedHosts: true,
      proxy: {
        '/api': { target: 'http://127.0.0.1:5000', changeOrigin: true },
        '/uploads': { target: 'http://127.0.0.1:5000', changeOrigin: true }
      }
    }
  };
});
