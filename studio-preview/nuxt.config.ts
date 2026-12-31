export default defineNuxtConfig({
  srcDir:'.',
  compatibilityDate: '2026-12-01',
  components:[{path:'~/components/content',global:true,pathPrefix:false}],
  modules: ['@nuxt/content','nuxt-studio'],
  content: { experimental:{sqliteConnector:'native'}, database: { type:'d1', bindingName:'CONTENT_DB' } },
  studio: {
    route:'/admin',
    repository:{provider:'github',owner:'mahdi2028git',repo:'medistore',branch:'feat/raw-nuxt-studio-cms-preview',rootDir:'studio-preview'},
    editor:{components:{include:['Meditoos*']}}
  },
  nitro:{preset:'cloudflare_module'},
  devtools:{enabled:false},
  app:{head:{title:'Nuxt Studio',htmlAttrs:{lang:'en',dir:'ltr'},meta:[{name:'robots',content:'noindex,nofollow'}], script:[{key:'open-studio',innerHTML:"try{if(new URLSearchParams(location.search).get('studio')==='1'){localStorage.setItem('studio-active',JSON.stringify({active:true,feature:'content',fsPath:location.pathname}))}}catch{}",tagPriority:'critical'}]}},
})
