import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const site='https://meditoos.ir'
const browser=await chromium.launch({channel:'chrome'})
for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:820}})
 p.setDefaultTimeout(9000)
 await p.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===site?r.continue():r.abort())
 await p.goto(site+'/login',{waitUntil:'networkidle'})
 await p.getByText('رمز عبورم را فراموش کرده‌ام',{exact:true}).click()
 await p.getByText('بازیابی خودکار',{exact:false}).waitFor()
 assert.equal(await p.locator('details.recovery a').first().getAttribute('href'),'/contact-us')
 await p.locator('#account input[autocomplete="current-password"]').fill('sample')
 await p.getByText('ثبت نام',{exact:true}).click()
 assert.equal(await p.locator('#account input[autocomplete="new-password"]').first().inputValue(),'')
 await p.getByText('حساب دارم',{exact:true}).click()
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 console.log('PASSED anonymous production login and signup navigation, recovery fallback',width)
 await p.close()
}
await browser.close()
for(const [route,flag] of [['customer-sms','enabled'],['customer-email','publicEnabled']]){
 const r=await fetch(site+'/api/'+route+'/status')
 const data=await r.json()
 assert.equal(data[flag],false)
 assert.match(r.headers.get('cache-control'),/no-store/)
 console.log('PASSED public transport off',route)
}
assert.equal((await fetch(site+'/api/admin/session')).status,403)
console.log('PASSED admin guard')