import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/favicon-32.png', 'icons/favicon-48.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Convivo',
        short_name: 'Convivo',
        description: 'La casa condivisa, in ordine.',
        lang: 'it',
        start_url: '/',
        display: 'standalone',
        background_color: '#0E1730',
        theme_color: '#0E1730',
        icons: [
          { src: '/icons/icon-192.png?v=4', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png?v=4', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png?v=4', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { navigateFallback: '/index.html', cleanupOutdatedCaches: true, importScripts: ['/push-sw.js'] },
    }),
  ],
  server: { port: 5173, strictPort: true },
  test: { environment: 'node' },
} as never)
