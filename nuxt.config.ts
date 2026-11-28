export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',

  // Capacitor кладёт в приложение готовые файлы, сервера на телефоне нет:
  // собираем обычный SPA (npm run generate → .output/public)
  ssr: false,

  modules: ['@vite-pwa/nuxt', '@nuxt/eslint'],

  css: [
    // Nunito лежит внутри приложения, поэтому работает офлайн и в Capacitor
    '@fontsource/nunito/500.css',
    '@fontsource/nunito/700.css',
    '@fontsource/nunito/800.css',
    '~/assets/css/tokens.css',
  ],

  app: {
    head: {
      htmlAttrs: { lang: 'ru' },
      title: 'Мими',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#FFE9F0' },
        { name: 'description', content: 'Няшные часы, будильники и покой с зайкой Мими' },
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    },
  },

  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: 'Мими',
      short_name: 'Мими',
      description: 'Няшные часы, будильники и покой с зайкой Мими',
      lang: 'ru',
      theme_color: '#FFE9F0',
      background_color: '#FFE9F0',
      display: 'standalone',
      orientation: 'portrait',
      start_url: '/',
      icons: [
        { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      navigateFallback: '/',
      globPatterns: ['**/*.{js,css,html,png,svg,ico,woff,woff2}'],
    },
    client: { installPrompt: true },
    // чтобы проверять офлайн-режим уже в dev
    devOptions: { enabled: true, type: 'module' },
  },
})
