import {chromium} from 'playwright'
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
writeFileSync('index.html',`<html dir="rtl"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div>
<script type="module">
import {createApp,computed,ref,onMounted} from 'vue'
Object.assign(window,{computed,ref,onMounted,definePageMeta:()=>{},useHead:()=>{},$fetch:async url=>fetch(url).then(r=>r.json())})
const page=location.pathname.endsWith('saba-inventory')?await import('/pages/saba-inventory.vue'):await import('/pages/mihan-inventory.vue')
createApp(page.default).mount('#app')
</script></html>`)
const server=await createServer({plugins:[vue()],server:{host:'127.0.0.1',port:5173}})
await server.listen()
const browser=await chromium.launch({channel:'chrome'})
try{
for(const width of [360,1280])for(const company of ['saba','mihan']){
 const p=await browser.newPage({viewport:{width,height:820}})
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>console.log(e.message))
 const calls=[]
 await p.route('**/api/**',route=>{
  calls.push(new URL(route.request().url()).pathname)
  return route.fulfill({json:{source:company==='saba'?'saba-livo':'mihan-imed-virtual',snapshot:'1405/09/20',rows:[
   {id:'123',name:'گان',quantity:0},{id:'095',name:'کلاه',quantity:null},{id:'042',name:'شلوار',quantity:10}
  ]}})
 })
 await p.goto('http://127.0.0.1:5173/dashboard/'+company+'-inventory')
 await p.locator('article').first().waitFor()
 assert.deepEqual(calls,['/api/admin/'+company+'-inventory'])
 assert.equal(await p.locator('article').count(),3)
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
 await p.locator('select').selectOption('zero')
 assert.match(await p.locator('article').innerText(),/گان/)
 await p.locator('select').selectOption('missing')
 assert.match(await p.locator('article').innerText(),/کلاه/)
 await p.locator('select').selectOption('all')
 await p.locator('input').fill('۰۴۲')
 assert.match(await p.locator('article').innerText(),/شلوار/)
 console.log('Report passed',company,width)
 await p.close()
}
}finally{await browser.close();await server.close()}
