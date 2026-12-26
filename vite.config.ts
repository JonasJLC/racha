import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative, so the build works at a domain root and in a subfolder such as GitHub Pages.
  base: './',
  plugins: [
    react(),
    VitePWA({
      // 'prompt', not 'autoUpdate': an automatic reload could throw away a lesson in progress.
      registerType: 'prompt',
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,svg,mp3}'] },
      manifest: {
        name: 'racha',
        short_name: 'racha',
        description: 'Spansk og eksamenstræning, få minutter ad gangen',
        lang: 'da',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f6f8fb',
        theme_color: '#f6f8fb',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  // The tests are pure logic with no shared state, so they need no isolation between files.
  test: { include: ['{src,scripts}/**/*.test.ts'], pool: 'threads', isolate: false },
})
