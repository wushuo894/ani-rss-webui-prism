import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import compression from 'vite-plugin-compression'
import path from 'node:path'

const serverHost = process.env.SERVER_HOST || 'http://127.0.0.1:7789'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    compression({
      verbose: true,
      disable: false,
      threshold: 10240,
      algorithm: 'gzip',
      ext: '.gz',
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 37790,
    proxy: {
      '/api': {
        target: serverHost,
        changeOrigin: true,
        secure: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, 'index.html'),
        bgmOauthCallback: path.resolve(import.meta.dirname, 'bgm-oauth-callback.html'),
      },
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom)/ },
            { name: 'radix', test: /node_modules[\\/]@radix-ui/ },
            { name: 'query', test: /node_modules[\\/]@tanstack[\\/]react-query/ },
            { name: 'icons', test: /node_modules[\\/]lucide-react/ },
          ],
        },
      },
    },
  },
})
