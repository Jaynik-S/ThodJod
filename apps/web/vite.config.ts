import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  build: {
    // Cache React separately without introducing a network request when a game ends.
    rollupOptions: { output: { manualChunks: { react: ['react', 'react-dom/client'] } } },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/socket.io': { target: 'http://127.0.0.1:3017', ws: true } },
  },
})
