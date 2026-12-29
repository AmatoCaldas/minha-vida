import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Caminho relativo: o mesmo build funciona na raiz de um domínio ou numa subpasta.
  base: './',
  plugins: [
    react(),
    VitePWA({
      // "prompt": a versão nova só entra quando a pessoa toca em "Atualizar",
      // para nunca recarregar a tela no meio de um texto.
      registerType: 'prompt',
      includeAssets: ['icone-180.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,svg}'], navigateFallback: 'index.html' },
      manifest: {
        id: 'minha-vida',
        name: 'Minha Vida',
        short_name: 'Minha Vida',
        description: 'Organizar o presente, planejar o futuro e preservar a história.',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F6F1E8',
        theme_color: '#F6F1E8',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    include: ['testes/**/*.test.ts'],
    coverage: { include: ['src/regras/**', 'src/dados/**', 'src/modelo/**'], reporter: ['text-summary', 'text'] },
  },
})
