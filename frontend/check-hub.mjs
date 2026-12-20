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

import * as h3 from 'h3'
import {DatabaseSync} from 'node:sqlite'
Object.assign(globalThis,h3)
const inbox=(await import('./server/api/saba-daily-inbox.js')).default
const db=new DatabaseSync(':memory:')
const binding={prepare(sql){const query=db.prepare(sql);return {run:()=>query.run(),bind:(...args)=>({run:()=>({meta:query.run(...args)})})}}}
const app=h3.createApp()
app.use(h3.eventHandler(event=>{event.context.cloudflare={env:{DB:binding}};return inbox(event)}))
const plugin={name:'fixture',configureServer(server){server.middlewares.use('/api/saba-daily-inbox',h3.toNodeListener(app))}}
const server=await createServer({plugins:[vue(),plugin],server:{host:'127.0.0.1',port:5173}})
await server.listen()
const browser=await chromium.launch({channel:'chrome'})
const url='http://127.0.0.1:5173/surveys'
for(const width of [320,390,1280]){
 const context=await browser.newContext({viewport:{width,height:850}})

 const p=await context.newPage()
 p.setDefaultTimeout(6000)
 p.on('pageerror',e=>console.log('Error:',e.message))
 p.on('response',r=>{if(r.url().includes('/api/'))console.log('PROBE',r.status(),r.url())})
 await p.goto(url)
 await p.getByText('ورود به پنل').waitFor()
 assert.equal(await p.locator('a').count(),1)
 for(const w of ['۱','۲']){
  await p.getByRole('button',{name:'گزارش کارگاه '+w}).click()
  assert.equal(p.url(),url)
  await p.getByLabel('شیفت').selectOption('صبح')
  await p.getByLabel('کد عددی').fill('۰۰۱۲')
  await p.getByLabel('واحد').selectOption('عدد')
  await p.getByLabel('سالم کامل',{exact:false}).fill('۰')
  await p.getByLabel('توقف واقعی برق').fill('۳۰')
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await p.getByText('ارسال برای بررسی مدیر').click()
  await p.getByText('گزارش دریافت شد و در انتظار بررسی است.').waitFor()
  assert.equal(await p.locator('input').count(),0)
  await p.getByText('بازگشت به انتخاب کارگاه').click()
 }
 assert.equal(await p.evaluate(()=>localStorage.length),0)
 console.log('PASSED',width,'inline both shops, mobile, receipt, return')
 await context.close()
}
const saved=db.prepare('SELECT * FROM saba_daily_inbox').all()
assert.equal(saved.length,6)
for(const [i,r] of saved.entries()){
 assert.equal(r.status,'pending')
 const report=JSON.parse(r.payload)
 assert.equal(report.shop,1+i%2);assert.equal(report.rows[0].code,'0012')
 assert.equal(report.rows[0].good,0);assert.equal(report.other,null)
 assert.equal(report.power,30)
}
const origin=new URL(url).origin
const post=(body,source=origin)=>fetch(origin+'/api/saba-daily-inbox',{method:'POST',headers:{origin:source,'content-type':'application/json'},body:JSON.stringify(body)})
const body={...JSON.parse(saved[0].payload),id:saved[0].request_id}
assert.equal((await post(body)).status,429)
assert.equal((await post({...body,secret:'x'})).status,400)
assert.equal((await post(body,'https://example.org')).status,403)
assert.equal((await post('x'.repeat(8300))).status,413)
for(const method of ['GET','PUT','PATCH','DELETE']){
 const res=await fetch(origin+'/api/saba-daily-inbox',{method})
 assert.equal(res.status,405);assert(!(await res.text()).includes('0012'))
}
for(let i=0;i<7;i++)assert.equal((await post({...body,id:crypto.randomUUID()})).status,i===6?429:202)
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM saba_daily_inbox').get().n,12)
console.log('PASSED memory SQLite, pending isolation, no read, quota, duplicate, origin, size and payload checks')
await browser.close();await server.close()