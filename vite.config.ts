import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { inspectAttr } from 'plugin-inspect-react-code'

// https://vite.dev/config/
export default defineConfig({
  // absolute: deep links (/app/learn, /scan/<lot> from a QR code) must load /assets, not /app/assets
  base: '/',
  plugins: [inspectAttr(), react()],
  server: {
    port: 3000,
  },
  // module workers (the map renderer, the offline assistant) are bundled as ES modules
  worker: { format: "es" },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
