import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
const url='https://meditoos.ir/surveys'
for(const width of [320,390,1280]){
 const p=await browser.newPage({viewport:{width,height:840}})
 p.setDefaultTimeout(9000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',route=>route.request().method()==='GET'&&new URL(route.request().url()).origin==='https://meditoos.ir'?route.continue():route.abort())
 const r=await p.goto(url,{waitUntil:'networkidle'})
 assert.equal(r.status(),200)
 assert.equal(await p.locator('link[rel=icon]').last().getAttribute('href'),'/saba-surveys.svg?brand=1')
 await p.locator('.brand img').evaluate(img=>img.decode())
 assert.equal(await p.locator('a').count(),1)
 assert.equal(await p.locator('a').getAttribute('href'),'/dashboard')
 for(const w of ['۱','۲']){
  await p.getByRole('button',{name:'گزارش کارگاه '+w}).click()
  await p.getByText('گزارش روزانه کارگاه '+w).waitFor()
  assert.equal(p.url(),url)
  assert.equal(await p.locator('input').first().inputValue().then(x=>/^14\d\d\/\d\d\/\d\d$/.test(x)),true)
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  p.once('dialog',d=>d.accept())
  await p.getByText('بازگشت به انتخاب کارگاه').click()
 }
 assert.equal(errors.length,0)
 console.log('PASSED anonymous live browser, logo and both workshops without sending',width)
 await p.close()
}
await browser.close()
const inbox=await fetch('https://meditoos.ir/api/saba-daily-inbox')
console.log('PROBE inbox GET',inbox.status)
assert.equal(inbox.status,405)
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const site='https://meditoos.ir'
for(const path of ['/surveys','/surveys/','/surveys?workshop=1','/dashboard/saba-capacity-survey?monthly=1','/dashboard/saba-capacity-survey?workshop=1','/dashboard/saba-capacity-survey?workshop=2','/api/admin/session','/api/admin/saba-planner-goods']){
 const r=await fetch(site+path,{redirect:'manual'})
 console.log('PROBE',path,r.status,r.headers.get('cache-control'))
 assert.equal(r.status,path.startsWith('/surveys')?200:path.startsWith('/api')?403:302)
 if(r.status===302)assert.equal(new URL(r.headers.get('location'),site).pathname,'/dashboard')
 if(path.startsWith('/surveys')){
  assert.match(r.headers.get('cache-control'),/no-store/)
  const html=await r.text();assert.match(html,/ورود به پنل/);assert.match(html,/saba-surveys-company-logo.svg/);assert.doesNotMatch(html.replaceAll('\\u002F','/').replace('"/surveys?workshop=1"','""'),/workshop=|monthly=|dashboard\/saba-capacity-survey|saba-production-planner|saba-planner-goods/)
 }
}
for(const asset of ['saba-surveys-company-logo.svg','saba-surveys.svg']){
 const r=await fetch(site+'/'+asset)
 assert.equal(r.status,200)
 assert.equal((await r.text()).trim(),readFileSync('public/'+asset,'utf8').trim())
 console.log('PASSED published asset',asset)
}
const main=await (await fetch(site+'/')).text()
assert(!main.includes('saba-surveys.svg'))
console.log('PASSED public homepage icon unaffected')