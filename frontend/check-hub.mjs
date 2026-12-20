import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const site='https://meditoos.ir'
const rows=await (await fetch(site+'/api/products')).json()
assert.equal(rows.length,23)
const browser=await chromium.launch({channel:'chrome'})
for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:840}})
 p.setDefaultTimeout(9500)
 const issues=new Set(), pending=new Set();p.on('request',r=>pending.add(r));p.on('requestfinished',r=>pending.delete(r));p.on('requestfailed',r=>pending.delete(r))
 p.on('pageerror',e=>issues.add('error '+e.message.slice(0,125)))
 p.on('console',c=>{if(['warning','error'].includes(c.type()))issues.add('console '+c.text().slice(0,135))})
 p.on('response',r=>{if(r.status()>=400)issues.add(r.status()+' '+new URL(r.url()).pathname)})
 p.on('requestfailed',r=>{if(!/ABORTED/.test(r.failure()?.errorText))issues.add('failed '+new URL(r.url()).pathname)})
 await p.route('**/*',r=>r.request().method()==='GET'?r.continue():r.abort())
 async function visit(path){
  const r=await p.goto(site+path,{waitUntil:'domcontentloaded',timeout:35000})
  await p.waitForTimeout(path==='/'?2400:350)
  const info=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.body.innerText.length,Array.from(document.images).filter(x=>x.complete&&!x.naturalWidth).length])
  if(info[0]>1||!info[1]||info[2]||r.status()>=400)issues.add('layout/status '+path+' '+r.status()+' '+info.join(','))
 }
 await visit('/')
 console.log('PROBE pending',width,[...pending].map(r=>new URL(r.url()).host+new URL(r.url()).pathname).join(' ').slice(0,350))
 console.log('PROBE',width,'cards',await p.locator('.goods-card').count())
 const q=p.getByLabel('جستجوی محصول',{exact:true})
 await q.fill('گان')
 await p.waitForTimeout(300)
 console.log('PROBE search',width,await p.locator('.goods-card').count())
 await q.fill('yyyyyyzzzzzz')
 await p.waitForTimeout(250)
 console.log('PROBE empty',width,await p.locator('.goods-card').count())
 await q.fill('')
 await p.locator('.goods-card .product-name').first().click({noWaitAfter:true})
 await p.locator('.product-purchase h1').waitFor()
 if(await p.locator('.purchase-action').count()){
  await p.locator('.purchase-action').first().click()
  await visit('/cart')
  console.log('PROBE cart',width,(await p.locator('body').innerText()).includes(rows[0].name))
 }
 for(const row of rows){
  await visit('/products/'+row.id)
  if(!await p.locator('.product-purchase h1').count()||!await p.locator('.pv-heading').count())issues.add('missing product '+row.id)
 }
 for(const path of ['/cart','/login','/dashboard','/dashboard/saba-capacity-report','/surveys','/surveys?workshop=1','/surveys?workshop=2'])await visit(path)
 console.log('PASSED visited 23 and routes',width)
 for(const issue of issues)console.log('PROBE issue',width,issue)
 await p.close()
}
for(const path of ['/api/orders','/api/admin/session','/api/admin/catalog','/dashboard/saba-capacity-report','/dashboard/saba-capacity-survey?monthly=1','/products/999999999','/missing-page-for-smoke']){
 const r=await fetch(site+path,{redirect:'manual'})
 console.log('PROBE status',path,r.status)
}
await browser.close()