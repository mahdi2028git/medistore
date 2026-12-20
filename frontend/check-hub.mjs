import {chromium} from 'playwright'
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
writeFileSync('index.html',`<html dir="rtl"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div>
<script type="module">
import * as Vue from 'vue'
import {createHead} from '@unhead/vue/client'
import {useHead} from '@unhead/vue'
const head=createHead()
head.push({link:[{rel:'icon',type:'image/png',href:'/meditoos-icon-192.png'}]})
import './assets/main.css'
Object.assign(window,Vue,{useState:(k,init)=>Vue.ref(init()),useRequestEvent:()=>({context:{surveyLinks:window.fixture}}),definePageMeta:()=>{},useHead,$fetch:async url=>fetch(url).then(r=>r.json())})
const page=location.pathname==='/surveys'?await import('/pages/surveys.vue'):await import('/pages/saba-capacity-survey.vue')
Vue.createApp(page.default).use(head).mount('#app')
</script></html>`)
const server=await createServer({plugins:[vue()],server:{host:'127.0.0.1',port:5173}})
await server.listen()
const browser=await chromium.launch({channel:'chrome'})
const url='http://127.0.0.1:5173/surveys'
for(const width of [320,390,1280]){
 const context=await browser.newContext({viewport:{width,height:850}})
 let account=null
 const rows=[{code:'0001',name:'گان نمونه',shop:1,basis:'عدد'},{code:'0002',name:'رول نمونه',shop:2,basis:'عدد'}]
 await context.route('**/api/admin/session',r=>r.fulfill({json:{role:account,sabaDraftId:account}}))
 await context.route('**/api/admin/saba-planner-goods',r=>r.fulfill({json:{rows}}))
 const writes=[]
 context.on('request',r=>{if(r.method()!=='GET')writes.push(r.method())})
 context.on('weberror',e=>console.log('Error:',e.error().message))
 let p=await context.newPage()
 context.setDefaultTimeout(6500)

 await p.goto(url)
 await p.getByText('ورود به پنل').waitFor()
 assert.equal(await p.locator('section').count(),2)
 assert.equal(await p.locator('a').count(),1)
 assert.equal(await p.locator('a').getAttribute('href'),'/dashboard')
 assert(!/workshop=|monthly=|saba-capacity-survey/.test(await p.locator('#app').innerHTML()))
 await p.addInitScript(()=>{window.fixture={first:'/dashboard/saba-capacity-survey?workshop=1',second:'/dashboard/saba-capacity-survey?workshop=2',month:'/dashboard/saba-capacity-survey?monthly=1',planner:'/dashboard/saba-production-planner/'}})
 account='admin'
 for(const [i,q] of ['workshop=1','workshop=2','monthly=1'].entries()){
  await p.goto(url)
  const link=p.locator('section a').nth(i)
  await link.waitFor()
  assert.equal(await p.locator('section a').count(),3)
  await p.locator('.brand img').evaluate(async img=>{await img.decode()})
  const dim=await p.locator('.brand img').boundingBox()
  assert(dim.width>=264&&dim.width<=421&&Math.abs(dim.width/dim.height-1689/385)<0.02)
  assert.equal(await p.locator('.brand img').getAttribute('alt'),'نشان شرکت صبا')
  assert.equal(await p.locator('link[rel=icon]').last().getAttribute('href'),'/saba-surveys.svg?brand=1')
  console.log('PROBE logo',width,dim.width,dim.height)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('section a')].every(a=>a.offsetHeight>=48&&parseFloat(getComputedStyle(a).fontSize)>=16)))
  assert(await p.evaluate(async()=>{let image=new Image();image.src='/saba-surveys.svg';await image.decode();return image.width===96}))
  await link.click()
  await p.waitForURL('**/dashboard/saba-capacity-survey?'+q)
  assert.equal(new URL(p.url()).search,'?'+q)
  await p.locator(i===2?'.monthly':'.daily article').waitFor()
  assert.equal(await p.locator('link[rel=icon]').last().getAttribute('href'),'/meditoos-icon-192.png')
 }
 assert.deepEqual(writes,[])
 console.log('PASSED',width,'denied session, label, mark, tap size and three real destinations')
 await context.close()
}
await browser.close();await server.close()