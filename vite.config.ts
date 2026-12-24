import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Meta Editor',
        short_name: 'MetaEditor',
        description: 'Editor metadata foto dan video (EXIF, IPTC, XMP) langsung di perangkat.',
        theme_color: '#111318',
        background_color: '#111318',
        display: 'standalone',
        lang: 'id',
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,wasm}'],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 35 * 1024 * 1024,
      },
    }),
  ],
})