export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  devtools: { enabled: false },
  ssr: true,
  // The storefront entry must not retain an outdated hydration asset manifest.
  routeRules: { '/': { headers: { 'cache-control': 'no-store' } } },
  nitro: { preset: 'cloudflare_module' },
  app: { head: { htmlAttrs: { lang: 'fa', dir: 'rtl' }, title: 'مدی‌طوس | فروشگاه تجهیزات پزشکی', link: [{rel:'manifest',href:'/manifest.webmanifest'},{rel:'icon',type:'image/png',href:'/meditoos-icon-192.png'},{rel:'apple-touch-icon',href:'/meditoos-icon-192.png'}], meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' },{name:'theme-color',content:'#087d79'},{name:'apple-mobile-web-app-capable',content:'yes'}] } },
  css: ['~/assets/main.css']
})
