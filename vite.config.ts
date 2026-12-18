import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // basicSsl: serve the dev site over HTTPS with a self-signed certificate. Browsers only allow
  // location access on secure pages, so without it a phone opening http://<laptop-ip>:5173
  // silently gets no location.
  plugins: [react(), basicSsl()],
  server: {
    host: true, // also listen on the local network, so phones on the same Wi-Fi can open it
    // The browser calls /api/... on this same HTTPS dev server, and Vite forwards it to the
    // backend. This avoids two browser blocks: an HTTPS page may not call plain http://localhost
    // (mixed content), and the backend sends no CORS headers. Like the API gateway, we strip the
    // /api prefix: /api/venues/search → venue-service's /venues/search.
    proxy: {
      '/api/venues': {
        target: 'https://venue-service-827184542579.asia-south1.run.app', // venue-service
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
