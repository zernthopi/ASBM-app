import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

// GitHub Pages sans domaine : https://<compte>.github.io/asbm-app/ → BASE_PATH=/asbm-app/
// Avec un domaine du club : BASE_PATH=/
const base = process.env.BASE_PATH ?? '/'
// Mode démo (VITE_DEMO=1) : faux client Supabase ; sinon module vide, rien n'est embarqué
const demo = process.env.VITE_DEMO === '1'
const clientDemo = fileURLToPath(new URL(demo ? './src/demo/client-demo.ts' : './src/demo/vide.ts', import.meta.url))

export default defineConfig({
  base,
  resolve: { alias: { '@client-demo': clientDemo } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // bandeau « Nouvelle version – recharger »
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'ASBM – Baby-foot Marseille',
        short_name: 'ASBM',
        description: 'Soirées, clés, tâches et vie du club ASBM',
        lang: 'fr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#EEF6FB',
        theme_color: '#0B1D3A',
        icons: [
          { src: 'icons/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff,woff2}'],
        navigateFallback: `${base}index.html`,
        runtimeCaching: [],
        importScripts: ['sw-push.js'], // notifications (public/sw-push.js)
      },
    }),
  ],
  test: { environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
})
