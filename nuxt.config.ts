export default defineNuxtConfig({
  modules: ['@nuxt/eslint', '@nuxtjs/prismic'],
  ssr: true,
  devtools: { enabled: true },
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      viewport: 'width=device-width, initial-scale=1',
      meta: [{ name: 'theme-color', content: '#f5f5f5' }],
      link: [
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/icons/favicon-32x32.png' },
        { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icons/favicon-192x192.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/icons/apple-touch-icon.png' },
      ],
      // Masque la page jusqu'à l'intro, sans rien cacher si JavaScript est désactivé.
      script: [{ innerHTML: 'document.documentElement.classList.add("intro-loading")', tagPosition: 'head' }],
    },
  },
  css: ['~/assets/css/fonts.css', '~/assets/css/main.css'],
  compatibilityDate: '2026-12-01',
  // Fichiers `about.html` plutôt que `about/index.html` : Cloudflare sert ainsi `/about` sans rediriger vers `/about/`
  nitro: { prerender: { autoSubfolderIndex: false, crawlLinks: true, failOnError: true, routes: ['/', '/404.html', '/projet/chez-moix'] } },
  // Ancienne adresse du projet « 28 Minutes - ARTE »
  routeRules: { '/projet/chez-moix': { redirect: { to: '/projet/28-minutes', statusCode: 301 } } },
  typescript: { strict: true },
})
