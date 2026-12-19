import {chromium} from 'playwright'
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
writeFileSync('index.html',`<html dir="rtl" lang="fa"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="app"></div>
<script type="module">
import * as Vue from 'vue'
import './assets/main.css'
const {h,ref,createApp,Suspense}=Vue
const account=location.search==='?admin'
const row={id:900001,name:'گان نمونه',kind:'goods',group:'گان',visible:true,featured:false,price_rial:null,customer:{name:'گان نمونه',specs:[]}}
Object.assign(window,Vue,{useRoute:()=>({params:{id:'900001'},query:{},path:location.pathname}),useSeoMeta:()=>{},definePageMeta:()=>{},useHead:()=>{},navigateTo:()=>{},useFetch:async path=>({data:ref(path==='/api/products'?[row]:account?{role:'admin',name:'آزمون'}:null),error:ref(null)}),$fetch:async url=>url==='/api/admin/orders'?{orders:[],counts:[],customers:0}:url==='/api/admin/catalog'?[row]:null})
const page=location.pathname==='/dashboard'?await import('/pages/dashboard.vue'):location.pathname==='/login'?await import('/pages/login.vue'):location.pathname.startsWith('/products/')?await import('/pages/products/item.vue'):await import('/pages/index.vue')
createApp({render:()=>h(Suspense,null,{default:()=>h(page.default)})}).mount('#app')
</script></html>`)
const server=await createServer({plugins:[vue()],server:{host:'127.0.0.1',port:5173}})
await server.listen()
const browser=await chromium.launch({channel:'chrome'})
for(const width of [360,1280]){
 const p=await browser.newPage({serviceWorkers:'block',viewport:{width,height:860}})
 p.setDefaultTimeout(6000)
 p.on('pageerror',e=>console.log('Error:',e.message.slice(0,300)))
 p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::ERR_FAILED'))console.log('Error:',m.text().slice(0,200))})
 await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:5173')?r.continue():r.abort())
 for(const path of ['/','/products/900001','/login','/dashboard','/dashboard?admin']){
  await p.goto('http://127.0.0.1:5173'+path)
  await p.locator(path==='/dashboard'?'.manager-login':path.endsWith('admin')?'.admin-shell':'header').first().waitFor()
  if(path==='/'){
   await p.locator('header input[type=search]').fill('گان')
   await p.getByRole('button',{name:'جستجو',exact:true}).click()
   await p.locator('#catalog').waitFor()
  }
  if(path==='/dashboard')assert.equal(await p.locator('.admin-shell').count(),0)
  if(path.endsWith('admin'))assert.equal(await p.locator('a[href*="saba-production-planner/#estimate"]').count(),1)
  if(path.startsWith('/products'))assert.match(await p.locator('body').innerText(),/گان نمونه/)
  const size=await p.evaluate(()=>document.documentElement.scrollWidth)
  console.log('PROBE',path,width,size)
  assert(size<=width)
  assert.doesNotMatch(await p.locator('body').innerText(),/Cloudflare|MongoDB|endpoint|\bAPI\b|JSON|SDK|debug|Nuxt/i)
 }
 console.log('PASSED shop and admin',width)
 await p.close()
}
await browser.close()
await server.close()