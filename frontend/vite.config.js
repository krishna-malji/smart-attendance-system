import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/authenticate': { target: 'http://localhost:8000', changeOrigin: true, timeout: 30000 },
      '/register': { target: 'http://localhost:8000', changeOrigin: true, timeout: 30000 },
      '/verify_voice': { target: 'http://localhost:8000', changeOrigin: true, timeout: 10000 },
      '/voice': { target: 'http://localhost:8000', changeOrigin: true, timeout: 15000 },
      '/bluetooth': { target: 'http://localhost:8000', changeOrigin: true, timeout: 15000 },
      '/dashboard': { target: 'http://localhost:8000', changeOrigin: true, timeout: 15000 },
      '/photos': { target: 'http://localhost:8000', changeOrigin: true },
      '/health': { target: 'http://localhost:8000', changeOrigin: true, timeout: 5000 },
      '/admin/login': { target: 'http://localhost:8000', changeOrigin: true, timeout: 10000 },
      '/admin/create': { target: 'http://localhost:8000', changeOrigin: true, timeout: 10000 },
      '/admin/list': { target: 'http://localhost:8000', changeOrigin: true, timeout: 10000 },
      '/admin/employee': { target: 'http://localhost:8000', changeOrigin: true, timeout: 10000 },
      '/user': { target: 'http://localhost:8000', changeOrigin: true, timeout: 15000 },
      '/reports': { target: 'http://localhost:8000', changeOrigin: true, timeout: 15000 },
    }
  },
  build: { sourcemap: false, minify: 'esbuild' }
})
