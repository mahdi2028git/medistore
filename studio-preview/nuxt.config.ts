export default defineNuxtConfig({
  srcDir:'.',
  compatibilityDate: '2026-12-01',
  modules: ['@nuxt/content','nuxt-studio'],
  content: { experimental:{sqliteConnector:'native'}, database: { type:'d1', bindingName:'CONTENT_DB' } },
  studio: {
    route:'/admin',
    repository:{provider:'github',owner:'mahdi2028git',repo:'medistore',branch:'feat/raw-nuxt-studio-cms-preview'},
    i18n:{defaultLocale:'fa'}
  },
  nitro:{preset:'cloudflare_module'},
  devtools:{enabled:false},
  app:{head:{title:'Nuxt Studio | مدیتوس',htmlAttrs:{lang:'fa',dir:'rtl'},meta:[{name:'robots',content:'noindex,nofollow'}]}},
})
