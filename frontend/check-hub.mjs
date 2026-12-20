import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const site=process.env.HUB_SITE||'http://127.0.0.1:3000'
const url=site+'/surveys'
const browser=await chromium.launch({channel:'chrome'})
const paths=['','?workshop=1','?workshop=2','?workshop=3','?workshop=01','?workshop=1&workshop=2','?workshop=','?workshop=1&workshop=1','?workshop=2x','?monthly=1']
for(const q of paths){
 const r=await fetch(url+q,{redirect:'manual'})
 assert.equal(r.status,200)
 assert.match(r.headers.get('cache-control'),/private, no-store/)
 const html=(await r.text()).replaceAll('\\u002F','/')
 assert(!/dashboard\/saba-capacity-survey|saba-production-planner|saba-planner-goods|script\.google|docs\.google/.test(html))
 if(q==='?workshop=1'||q==='?workshop=2')assert(html.includes('گزارش روزانه کارگاه '+(q.endsWith('1')?'۱':'۲')))
 else for(const n of [1,2])assert(html.includes('href="/surveys?workshop='+n+'"'))
 console.log('PROBE',q||'base',r.status,r.headers.get('cache-control'))
}
for(const width of [320,390,1280]){
 const p=await browser.newPage({viewport:{width,height:840}})
 p.setDefaultTimeout(12000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',route=>route.request().method()==='GET'&&new URL(route.request().url()).origin===site?route.continue():route.abort())
 await p.goto(url,{waitUntil:'networkidle'})
 await p.locator('.brand img').evaluate(img=>img.decode())
 for(const [i,w] of ['۱','۲'].entries()){
  const link=p.getByRole('link',{name:'گزارش کارگاه '+w,exact:true})
  const target=url+'?workshop='+(i+1)
  assert.equal(await link.evaluate(a=>a.href),target)
  assert((await link.boundingBox()).height>=48)
  await link.click()
  await p.waitForURL(target)
  const form=p.getByText('گزارش روزانه کارگاه '+w,{exact:true})
  await form.waitFor()
  await p.goto(target,{waitUntil:'networkidle'})
  await form.waitFor()
  assert.equal(await p.locator('form').count(),1)
  assert.match(await p.locator('input').first().inputValue(),/^14\d\d\/\d\d\/\d\d$/)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const calls=[]
  await p.route('**/api/saba-daily-inbox',r=>{calls.push(r.request().postDataJSON());return r.fulfill({status:202,json:{status:'pending'}})})
  const click=t=>p.getByRole('button',{name:t,exact:true}).click()
  if(i===1)await click('نمایش فرم کامل')
  await p.getByLabel('شیفت').selectOption('صبح')
  if(i===0)await click('بعدی')
  await p.getByLabel('کد عددی').first().fill('۰۰۱۲')
  await p.getByLabel('واحد').first().selectOption('ست')
  await p.getByLabel('سالم کامل').first().fill('۴۰۰')
  if(i===0){
   await p.locator('summary').first().click()
   await p.getByLabel('بستهٔ کامل آماده').fill('۴')
   await p.getByLabel('تعداد در هر بسته').fill('۱۰۰')
   await click('افزودن محصول دیگر')
   await p.getByLabel('کد عددی').last().fill('۰۰۱۲')
   await p.getByLabel('واحد').last().selectOption('عدد')
   await p.getByLabel('سالم کامل').last().fill('۰')
   await click('بعدی');await p.getByRole('alert').waitFor()
   await p.getByLabel('کد عددی').last().fill('۰۰۲۳')
   await click('بعدی')
  }
  await p.getByLabel('توقف واقعی برق').fill('۳۰')
  await click('مرور گزارش')
  await p.locator('.review').waitFor()
  assert.equal(calls.length,0)
  await click(i===0?'قبلی':'ویرایش')
  assert.equal(await p.getByLabel('توقف واقعی برق').inputValue(),'۳۰')
  await click('مرور گزارش')
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await click('ارسال برای بررسی مدیر')
  await p.getByText('گزارش دریافت شد و در انتظار بررسی است.').waitFor()
  assert.equal(calls.length,1)
  assert.equal(calls[0].shop,i+1);assert.equal(calls[0].power,30)
  assert.equal(calls[0].rows[0].good,400)
  assert.equal(calls[0].other,null)
  if(!i){assert.equal(calls[0].rows[0].packs,4);assert.equal(calls[0].rows[1].good,0)}
  await p.unroute('**/api/saba-daily-inbox')
  console.log('PASSED',width,i+1,'mocked submission, review, receipt')
  await p.getByText('بازگشت به انتخاب کارگاه').click()
  await p.waitForURL(url)
  await link.waitFor()
 }
 await p.goto(url+'?workshop=1&workshop=2',{waitUntil:'networkidle'})
 assert.equal(await p.locator('form').count(),0)
 assert.equal(await p.locator('.choices a').count(),2)
 assert.deepEqual(errors,[])
 console.log('PASSED',width,'anonymous links, direct load, back, duplicate rejection')
 await p.close()
}
await browser.close()
for(const [path,status] of [['/api/saba-daily-inbox',405],['/api/admin/session',403],['/api/admin/saba-planner-goods',403],['/dashboard/saba-capacity-survey?workshop=1',302],['/dashboard/saba-capacity-survey?workshop=2',302],['/dashboard/saba-capacity-survey?monthly=1',302]]){
 const r=await fetch(site+path,{redirect:'manual'})
 console.log('PROBE',path,r.status)
 assert.equal(r.status,status)
}