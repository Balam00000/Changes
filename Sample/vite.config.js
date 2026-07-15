import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // All requests starting with /api are forwarded to the Spring Boot backend.
      // Spring Boot context-path is /api/v1, and the axios baseURL is /api/v1, so:
      //   Frontend: GET /api/v1/auth/login
      //   → Proxy:  GET http://localhost:8300/api/v1/auth/login
      '/api': {
        target: 'http://localhost:8300',
        changeOrigin: true,
        secure: false,
        // No rewrite needed — backend context-path is already /api
      },
    },
  },
});
