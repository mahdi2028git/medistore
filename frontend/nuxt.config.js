export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  devtools: { enabled: false },
  ssr: true,
  nitro: { preset: 'cloudflare_module' },
  app: { head: { htmlAttrs: { lang: 'fa', dir: 'rtl' }, title: 'مدی‌طوس | فروشگاه تجهیزات پزشکی', meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }] } },
  css: ['~/assets/main.css']
})
