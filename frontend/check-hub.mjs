import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const site=process.env.HUB_SITE||'http://127.0.0.1:3000'
const browser=await chromium.launch({channel:'chrome'})
for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:850}})
 p.setDefaultTimeout(9000)
 const writes=[],errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',route=>{
  const r=route.request()
  if(r.method()!=='GET'){if(!r.url().includes('/cdn-cgi/rum'))writes.push(r.method());return route.abort()}
  return new URL(r.url()).origin===site?route.continue():route.abort()
 })
 await p.goto(site+'/dashboard?mode=demo',{waitUntil:'networkidle'})
 await p.getByText('کاتالوگ محصولات صبا',{exact:true}).first().click()
 await p.getByText('ویرایش مشخصات و قیمت',{exact:true}).first().click()
 const box=p.locator('.profile-form .picture')
 await box.locator('summary').click()
 const input=box.locator('input')
 const bytes=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=120;c.height=100;return c.toDataURL().split(',')[1]})
 const png={name:'sample.png',mimeType:'image/png',buffer:Buffer.from(bytes,'base64')}
 await input.setInputFiles(png)
 await box.locator('img').waitFor()
 await box.locator('img').evaluate(img=>img.decode())
 const url=await box.locator('img').getAttribute('src')
 assert(url.startsWith('blob:'))
 assert.equal(await box.locator('a').getAttribute('download'),'900001-product.webp')
 const download=p.waitForEvent('download')
 await box.locator('a').click()
 assert.equal((await download).suggestedFilename(),'900001-product.webp')
 await input.setInputFiles({...png,buffer:Buffer.from('<svg/>')})
 await box.getByRole('alert').waitFor()
 assert.equal(await box.locator('img').getAttribute('src'),url)
 await input.setInputFiles({...png,buffer:Buffer.alloc(5242881)})
 await box.getByText('حجم عکس',{exact:false}).waitFor()
 await input.setInputFiles(png)
 await p.waitForFunction(old=>document.querySelector('.picture img').src!==old,url)
 assert(await p.locator('.profile-form').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
 await box.getByText('پاک کردن پیش‌نمایش').click()
 assert.equal(await box.locator('img').count(),0)
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[])
 console.log('PASSED demo product photo preview, invalid file, size, replacement, download and removal with no writes',width)
 await p.close()
}
await browser.close()