import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/auth': 'http://localhost:3001',
      '/customers': 'http://localhost:3001',
      '/profile': 'http://localhost:3001',
      '/tiers': 'http://localhost:3001',
    },
  },
})
