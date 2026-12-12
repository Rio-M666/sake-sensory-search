import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import sakes from '../data/sake_enriched.json'

export default defineConfig({
  plugins: [react()],
  // Bundle the public profiles so browsing and matching also work without the API.
  define: {
    __SAKES__: JSON.stringify(sakes.map(({ embedding_text, ...sake }) => sake)),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
