import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const origin='https://meditoos.ir'
const path='/dashboard/saba-capacity-survey'
const res=await fetch(origin+path,{redirect:'manual'})
console.log('Survey HTTP',res.status,res.headers.get('location'),res.headers.get('cache-control'))
assert.equal(res.status,302)
assert.equal(new URL(res.headers.get('location'),origin).href,origin+'/dashboard')
assert.match(res.headers.get('cache-control'),/no-store/)
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const width of [360,1280]){
  const page=await browser.newPage({viewport:{width,height:820}})
  await page.goto(origin+path,{waitUntil:'domcontentloaded'})
  await page.locator('.manager-login-card').waitFor({timeout:10000})
  assert.equal(await page.locator('#saba-survey').count(),0)
  await page.route('**/api/admin/saba-capacity**',r=>r.fulfill({json:{products:[]}}))
  await page.goto(origin+'/dashboard/saba-capacity-report',{waitUntil:'domcontentloaded'})
  await page.locator('a[href="'+path+'"]').click({timeout:10000})
  await page.locator('.manager-login-card').waitFor({timeout:10000})
  assert.equal(await page.locator('#saba-survey').count(),0)
  console.log('PASSED live unauthenticated direct and production links',width)
  await page.close()
 }
}finally{await browser.close()}
