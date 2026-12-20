import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const site=process.env.HUB_SITE||'http://127.0.0.1:3000'
const rows=await (await fetch(site+'/api/products')).json()
assert.equal(rows.length,23)
const browser=await chromium.launch({channel:'chrome'})
for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:840}})
 p.setDefaultTimeout(12000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',route=>{
  const r=route.request()
  if(r.method()!=='GET')return route.abort()
  if(new URL(r.url()).origin!==site)return route.fulfill({status:403,body:''})
  return route.continue()
 })
 async function visit(path,status=200){
  const r=await p.goto(site+path,{waitUntil:'load',timeout:22000})
  assert.equal(r.status(),status)
  await p.waitForTimeout(420)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 }
 await visit('/')
 assert.equal(await p.locator('.goods-card').count(),23)
 const q=p.getByLabel('جستجوی محصول',{exact:true})
 await q.fill('گان');assert((await p.locator('.goods-card').count())>0)
 await q.fill('zzzzz');assert.equal(await p.locator('.goods-card').count(),0)
 await q.fill('')
 await p.locator('footer').scrollIntoViewIfNeeded()
 await p.getByText('مشاهده نماد اعتماد').waitFor()
 await p.locator('img[src="/marketplaces/emalls.svg"]').waitFor()
 const row=rows.find(r=>r.orderable!==false)
 const dest=p.locator('a.product-name[href="/products/'+row.id+'"]').first()
 await dest.click()
 await p.waitForURL(site+'/products/'+row.id)
 await p.waitForTimeout(550)
 await p.locator('.purchase-action').first().click()
 await p.waitForFunction(id=>JSON.parse(localStorage.getItem('meditoos-goods-cart')||'[]').some(x=>x.id===id),row.id)
 await visit('/cart')
 await p.locator('.basket-line strong').first().waitFor()
 assert.equal((await p.locator('.basket-line strong').first().innerText()).trim(),row.name.trim())
 await visit('/products/999999999',404)
 await p.getByText('این محصول در کاتالوگ فعال نیست').waitFor()
 for(const r of rows){
  await visit('/products/'+r.id)
  assert.equal((await p.locator('.product-purchase h1').innerText()).trim(),r.name.trim())
  assert.equal(await p.locator('.pv-heading').count(),1)
 }
 for(const path of ['/login','/dashboard','/dashboard/saba-capacity-report','/surveys','/surveys?workshop=1','/surveys?workshop=2'])await visit(path)
 console.log('PASSED',width,'all 23 pages, login, dashboard guest, capacity report guest, surveys')
 assert.deepEqual(errors,[])
 console.log('PASSED',width,'catalog, search, lazy badges and fallback, cart restore, Persian product 404')
 await p.close()
}
await browser.close()