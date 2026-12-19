import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try {
 for(const width of [360,1280]){
  const page=await browser.newPage({viewport:{width,height:820}})
  await page.route('**/api/admin/saba-capacity**',r=>r.abort())
  page.setDefaultTimeout(10000)
  try{
  const origin='https://meditoos.ir'
  for(const path of ['/','/#catalog','/dashboard']){
   await page.goto(origin+path,{waitUntil:'domcontentloaded'})
   await page.locator(path==='/dashboard'?'.manager-login-card':'#catalog').waitFor({state:'visible'})
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
   if(path==='/#catalog')assert.ok(await page.evaluate(()=>document.querySelector('#catalog').getBoundingClientRect().top>=document.querySelector('header').getBoundingClientRect().bottom))
   console.log('Public',path,width,await page.evaluate(()=>[document.documentElement.scrollWidth,document.querySelector('#catalog')?.getBoundingClientRect().top,document.querySelector('header')?.getBoundingClientRect().bottom]))
   if(path==='/#catalog'){
    const link=await page.locator('a[href^="/products/"]').first().getAttribute('href')
    assert.match(link,/^\/products\/\d+$/)
    await page.goto(origin+link,{waitUntil:'domcontentloaded'})
    await page.locator('.product-purchase h1').waitFor()
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    console.log('Product',width,await page.evaluate(()=>document.documentElement.scrollWidth))
   }
  }
  }catch(e){console.error('Public check failed',width,e.message);process.exitCode=1}
  try{
  const base='https://meditoos.ir'
  const root='/dashboard/saba-production-planner/'
  const manifest=await page.request.get(base+root+'saba-manifest.webmanifest')
  assert.equal(manifest.status(),200)
  assert.match(manifest.headers()['content-type'],/application\/manifest\+json/)
  const data=await manifest.json()
  for(const key of ['scope','id','start_url'])assert.equal(data[key],root)
  for(const icon of data.icons){
    assert.ok(icon.src.startsWith(root))
    const response=await page.request.get(base+icon.src)
    const bytes=await response.body()
    console.log('Icon size',bytes.readUInt32BE(16),bytes.readUInt32BE(20))
    console.log('Icon',icon.sizes,response.status(),response.headers()['content-type'])
    assert.equal(response.status(),200)
    assert.match(response.headers()['content-type'],/image\/png/)
  }
  const result={products:['گان'],revision:1,row:{workshop:'1',month:'1405-09',product:'گان',confirmed:true,unit:'single',steps:[{name:'برش',plan:100,logs:[{day:1,shift:1,minutes:100,stop:0,good:80,waste:20}]}]}}
  const worker=await page.request.get(base+root+'saba-offline.js')
  assert.match(worker.headers()['content-type'],/javascript/)
  assert.equal(worker.headers()['service-worker-allowed'],root)
  console.log('Icon worker',worker.status(),worker.headers()['content-type'])
  await page.route('**/api/admin/saba-capacity**',r=>r.fulfill({json:result}))
  await page.goto(base+'/dashboard/saba-capacity-report',{waitUntil:'domcontentloaded'})
  await page.locator('[placeholder="۱۴۰۵-۰۹"]').fill("1405-09")
  await page.locator('[list]').fill('گان')
  await page.locator('form button[type=submit]').first().click()
  const box=page.locator('.planning')
  await box.locator('summary').click()
  const click=t=>box.getByText(t,{exact:false}).first().click()
  await click('شروع برنامه')
  await click('افزودن شیفت منبع')
  await click('افزودن گزارش')
  for(const [k,v] of Object.entries({'کد منبع':'P','دقیقه شیفت':'100','غیبت یا توقف':'0','کد نفر':'P','کد ماشین یا دستی':'دستی','دقیقه مفید':'50'}))await box.getByLabel(k,{exact:true}).fill(v)
  await box.locator('input[type=checkbox]').last().check()
  await box.getByText(/سقف سالم ۴۰/).waitFor()
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  console.log('Report passed',width)
  await page.goto(base+'/dashboard',{waitUntil:'domcontentloaded'})
  await page.getByText('ورود به مدیریت مدیتوس',{exact:true}).first().waitFor()
  console.log('Admin login rendered',width)
  }catch(e){console.error('Fixture check failed',width,e.message,(await page.locator('body').innerText()).slice(0,350));process.exitCode=1}
  await page.close()
 }
} finally { await browser.close() }
