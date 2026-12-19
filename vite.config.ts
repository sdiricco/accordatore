import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import Icons from 'unplugin-icons/vite'

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    // Icone Iconify compilate nel bundle: niente richieste di rete, funzionano offline.
    Icons({ compiler: 'vue3', scale: 1 }),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'logo.svg'],
      manifest: {
        name: 'Accordatore',
        short_name: 'Accordatore',
        description: 'Accordatore per chitarra, basso, ukulele e altri strumenti a corda',
        lang: 'it',
        theme_color: '#262626',
        background_color: '#262626',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Il modulo WebAssembly va in cache per l'uso offline.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,wasm,woff2}'],
        // Basta il woff2 di PrimeIcons: gli altri formati sono solo fallback.
        globIgnores: ['**/primeicons-*.svg'],
      },
      devOptions: { enabled: false },
    }),
  ],
})
