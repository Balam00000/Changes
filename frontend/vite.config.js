import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // All requests starting with /api are forwarded to Spring Boot backend
      // Spring Boot context-path is /api, so:
      //   Frontend: GET /api/auth/login
      //   → Proxy:  GET http://localhost:8300/api/auth/login
      '/api': {
        target: 'http://localhost:8300',
        changeOrigin: true,
        secure: false,
        // No rewrite needed — backend context-path is already /api
      },
    },
  },
});
