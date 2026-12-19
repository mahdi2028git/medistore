import {chromium} from 'playwright'
import {rewriteSabaHtml} from './saba-integration.js'
import assert from 'node:assert/strict'
const base='https://meditoos.ir/dashboard/saba-production-planner/'
const browser=await chromium.launch({channel:'chrome'})
const preview=true
try{
for(const width of [360,1280]){
 const page=await browser.newPage({viewport:{width,height:820}})
 page.setDefaultTimeout(8000)
 const requests=[]
 page.on('request',req=>{if(req.method()!=='GET'||req.url().includes('/api/'))requests.push([req.method(),new URL(req.url()).pathname])})
 page.on('pageerror',e=>console.log('Error:',e.message))
 if(preview){
  await page.route(base,async route=>{
   const r=await route.fetch()
   await route.fulfill({response:r,body:rewriteSabaHtml(await r.text())})
  })
  await page.route('**/saba-*.mjs',route=>route.fulfill({path:'./'+new URL(route.request().url()).pathname.slice(1),contentType:'application/javascript'}))
 }else{
  const res=await page.request.get('https://meditoos.ir/api/admin/saba-planner-goods')
  assert.equal(res.status(),403)
  await page.goto(base+'#estimate')
  await page.getByText('ورود به مدیریت مدیتوس').waitFor()
  assert.equal(await page.locator('#saba-goods #items').innerText(),'')
  await page.goto('about:blank')
  requests.length=0
 }
 const rows=Array.from({length:24},(_,i)=>({code:'T'+i,name:'نمونه '+i,kind:'مواد و ملزومات',shop:null,unit:'عدد',source:'master',active:true}))
 rows.push({code:'123',name:'گان بیمار تک',shop:1,basis:'عدد',kind:'محصول تولیدی',source:'master',active:true})
 rows.push({code:'456',name:'لباس بیمار',shop:2,basis:'عدد',kind:'محصول تولیدی',source:'master',active:true})
 await page.route('**/api/admin/saba-planner-goods',r=>r.fulfill({json:{rows}}))
 await page.goto(base+'#estimate')
 const panel=page.locator('#saba-goods')
 const get=id=>panel.locator('#'+id)
 await get('next').click()
 await get('made').click()
 assert.equal(await get('pick').locator('option').count(),3)
 await get('shop').selectOption('2')
 assert.equal(await get('pick').locator('option').count(),2)
 await get('all').click()
 await get('q').fill('۱۲۳')
 await get('pick').selectOption('123')
 for(const [key,value] of Object.entries({qty:1000,start:'۱۴۰۵/۰۱/۰۱',shift:480,power:0,stop:0,busy:0,setup:0,holidays:'۱۴۰۵/۱/۲',material:100,labor:50,packing:10,overhead:20,waste:0}))await get(key).fill(String(value))
 await get('steps').locator('input[name=name]').fill('دوخت')
 await get('steps').locator('input[name=rate]').fill('۴۵۰')
 await get('currency').selectOption('تومان')
 await get('mode').selectOption('plan')
 await get('routeOK').check()
 await get('calendarOK').check()
 const result=await get('result').innerText()
 assert.match(result,/۳ روز کاری/)
 assert.match(result,/۱۴۰۵\/۰۱\/۰۴/)
 assert.match(result,/۱۸۰٬۰۰۰/)
 assert.equal(await get('actual').innerText(),'ثبت نشده')
 await get('sample').click()
 await get('samples').locator('input[name=date]').fill('1404/12/28')
 await get('samples').locator('input[name=good]').fill('420')
 assert.match(await get('actual').innerText(),/۴۲۰ عدد سالم در روز/)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
 assert.deepEqual(requests.filter(([method,path])=>!(method==='POST'&&path==='/cdn-cgi/rum')),[['GET','/api/admin/saba-planner-goods']])
 assert.equal(await page.evaluate(()=>localStorage.getItem('saba-v2')),null)
 await panel.locator('summary').click()
 await page.locator('main > .tabs').waitFor()
 console.log('PASSED calculator and admin goods',width)
 await page.close()
}
}finally{await browser.close()}