import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    server: {
      // Même origine que l'API en dev : /api est relayé vers Symfony
      proxy: { '/api': { target: env.API_TARGET || 'http://127.0.0.1:8000', changeOrigin: true } },
    },
  }
})
