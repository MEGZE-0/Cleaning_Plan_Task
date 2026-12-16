import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: { '/api': { target: 'http://127.0.0.1:3000', changeOrigin: true, rewrite: (path) => path.replace(/^\/api/, '') } },
  },
  preview: { host: '0.0.0.0', allowedHosts: true },
  build: {
    rolldownOptions: { output: { codeSplitting: { groups: [
      { name: 'react-vendor', test: /node_modules[\\/](?:react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/, priority: 10 },
      { name: 'supabase-vendor', test: /node_modules[\\/]@supabase[\\/]/, priority: 8 },
      { name: 'query-vendor', test: /node_modules[\\/]@tanstack[\\/]/, priority: 8 },
    ] } } },
  },
});
