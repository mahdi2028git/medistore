export default defineNuxtConfig({
  srcDir: '.',
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  ssr: true,
  nitro: { preset: 'cloudflare_module' },
  css: ['~/assets/site.css'],
  app: { head: {
    htmlAttrs: { lang: 'en', dir: 'ltr' },
    title: 'Meditoos | Medical apparel and hospital textiles',
    meta: [{ name:'viewport', content:'width=device-width, initial-scale=1' }, { name:'theme-color', content:'#087d79' }],
    link: [{ rel:'icon', href:'https://meditoos.ir/meditoos-icon-192.png', type:'image/png' }]
  }}
})