import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try {
 for(const width of [360,1280]){
  const page=await browser.newPage({viewport:{width,height:820}})
  page.setDefaultTimeout(10000)
  const origin='https://meditoos.ir'
  for(const path of ['/','/#catalog','/dashboard']){
   await page.goto(origin+path,{waitUntil:'domcontentloaded'})
   await page.locator(path==='/dashboard'?'.manager-login-card':'#catalog').waitFor({state:'visible'})
   console.log('Public',path,width,await page.evaluate(()=>[document.documentElement.scrollWidth,document.querySelector('#catalog')?.getBoundingClientRect().top,document.querySelector('header')?.getBoundingClientRect().bottom]))
   if(path==='/#catalog'){
    const link=await page.locator('a[href^="/products/"]').first().getAttribute('href')
    assert.match(link,/^\/products\/\d+$/)
    await page.goto(origin+link,{waitUntil:'domcontentloaded'})
    await page.locator('.product-purchase h1').waitFor()
    console.log('Product',width,await page.evaluate(()=>document.documentElement.scrollWidth))
   }
  }
  const base='http://localhost:3000'
  const result={products:['گان'],revision:1,row:{workshop:'1',month:new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'2-digit',timeZone:'Asia/Tehran'}).format(new Date()).split('/').reverse().join('-'),product:'گان',confirmed:true,unit:'single',steps:[{name:'برش',plan:100,logs:[{day:1,shift:1,minutes:100,stop:0,good:80,waste:20}]}]}}
  await page.route('**/api/admin/saba-capacity**',r=>r.fulfill({json:result}))
  await page.goto(base+'/dashboard/saba-capacity-report')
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
  await page.goto(base+'/dashboard')
  await page.getByText('ورود به مدیریت مدیتوس',{exact:true}).first().waitFor()
  console.log('Admin login rendered',width)
  await page.close()
 }
} finally { await browser.close() }
