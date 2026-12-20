import {chromium} from 'playwright'
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
writeFileSync('index.html',`<html dir="rtl"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div>
<script type="module">
import * as Vue from 'vue'
import './assets/main.css'
Object.assign(window,Vue,{definePageMeta:()=>{},useHead:()=>{},$fetch:async url=>fetch(url).then(r=>r.json())})
const page=await import('/pages/saba-capacity-survey.vue')
Vue.createApp(page.default).mount('#app')
</script></html>`)
const server=await createServer({plugins:[vue()],server:{host:'127.0.0.1',port:5173}})
await server.listen()
const browser=await chromium.launch({channel:'chrome'})
const url='http://127.0.0.1:5173/dashboard/saba-capacity-survey?monthly=1'
for(const width of [360,1280]){
 const context=await browser.newContext({viewport:{width,height:850}})
 let account=null
 const rows=[{code:'0001',name:'گان نمونه',shop:1,basis:'عدد'},{code:'0002',name:'رول نمونه',shop:2,basis:'عدد'}]
 await context.route('**/api/admin/session',r=>r.fulfill({json:{role:'admin',sabaDraftId:account}}))
 await context.route('**/api/admin/saba-planner-goods',r=>r.fulfill({json:{rows}}))
 const writes=[]
 context.on('request',r=>{if(r.method()!=='GET')writes.push(r.method())})
 context.on('weberror',e=>console.log('Error:',e.error().message))
 let p=await context.newPage()
 context.setDefaultTimeout(6500)
 const root=()=>p.locator('.monthly')
 const btn=t=>root().getByRole('button',{name:t,exact:true})
 const fill=(t,v)=>root().getByLabel(t).first().fill(String(v))
 const pass='test only long pass'
 async function start(shop='1',month='۱۴۰۵/۰۱'){
  await p.goto(url);await p.waitForTimeout(500);console.log('PROBE', (await p.locator('body').innerText()).slice(0,300))
  await root().locator('select').first().selectOption(shop)
  await fill('ماه شمسی',month)
  await fill('رمز برای',pass)
 }
 const next=async()=>{await btn('بعدی').click();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))}
 async function unlock(shop,month){
  await start(shop,month)
  await btn('باز کردن یا ایجاد پیش‌نویس رمزدار در مرورگر').click()
 }
 await start()
 assert.equal(await root().getByText('باز کردن یا ایجاد پیش‌نویس رمزدار در مرورگر').count(),0)
 await btn('شروع برنامه با ذخیرهٔ فایل').click()
 await btn('انتخاب همهٔ روزها').click()
 await root().getByLabel('تقویم و روزهای تعطیل').check()
 await next()
 await root().locator('#monthlyProduct').selectOption('0001')
 await fill('هدف ماه','۳۰۰');await fill('موعد شمسی','۱۴۰۵/۰۱/۰۲')
 await next();await btn('قبلی').click()
 assert.equal(await root().getByLabel('هدف ماه').inputValue(),'300')
 await next()
 for(const [k,v] of [['دقیقهٔ روز کاری',145],['دقیقهٔ روزانه',30],['سالم معمول',300],['نفر حاضر',3],['چرخ سالم',3]])await fill(k,v)
 await next()
 await root().getByLabel('وضعیت مواد').selectOption('کافی')
 await root().getByLabel('منبع برش').selectOption('کارگاه')
 await btn('افزودن قطعه').click()
 for(const [k,v] of [['قطعه','آستین'],['تعداد در هر محصول',2],['قطعه در یک لایه',4],['تعداد لایه',10],['ضایعات کل',0],['دقیقه هر نوبت',3]])await fill(k,v)
 await root().getByLabel('فرمول و زمان برش').check()
 await next()
 await fill('تعداد محصول در دسته',100)
 for(const [i,name] of ['برش','دوخت','بسته‌بندی'].entries()){
  await btn('افزودن ایستگاه').click()
  const op=root().locator('article').nth(i)
  await op.getByLabel('عملیات').selectOption(name)
  for(const [k,v] of [['شمارهٔ پیش',i],['نفر فعال',1],['گروه نفرات','P'+i],['چرخ فعال',1],['گروه چرخ','M'+i],['دقیقهٔ پردازش',[15,30,10][i]]])await op.getByLabel(k).fill(String(v))
 }
 await root().getByLabel('ترتیب، مهارت').check()
 assert.match(await root().innerText(),/۱۱۵/)
 await next()
 const paper=root().locator('.paper')
 console.log('PROBE', (await paper.innerText()).slice(0,690))
 assert.match(await paper.innerText(),/کسری ۰/)
 assert.match(await paper.innerText(),/متوالی ۱۶۵/)
 assert.match(await paper.innerText(),/۱۱۵ دقیقه/)
 await p.evaluate(()=>window.print=()=>window.printed=true)
 await btn('چاپ برنامهٔ ماهانه').click()
 assert(await p.evaluate(()=>window.printed))
 await p.emulateMedia({media:'print'})
 assert(await root().locator('.controls').isHidden())
 assert((await p.pdf({preferCSSPageSize:true})).length>5000)
 await p.emulateMedia({media:'screen'})
 await root().locator('details summary').last().click()
 await fill('رمز فایل خروجی',pass)
 const dl=p.waitForEvent('download')
 await btn('دریافت فایل رمزدار ماه').click()
 const path=await (await dl).path()
 await start()
 await root().locator('input[type=file]').setInputFiles(path)
 await root().locator('.paper').waitFor()
 assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('saba:monthly')).length),0)
 console.log('PASSED file mode',width)
 account='account-000000001'
 await unlock()
 await next();await root().locator('#monthlyProduct').selectOption('0001')
 await fill('هدف ماه','301')
 await root().getByText('پیش‌نویس رمزدار ذخیره شد.').waitFor()
 assert(!await p.evaluate(()=>JSON.stringify(localStorage).includes('گان نمونه')))
 await p.reload()
 await root().locator('select').first().selectOption('1')
 await fill('ماه شمسی','1405/01');await fill('رمز برای',pass)
 await btn('باز کردن یا ایجاد پیش‌نویس رمزدار در مرورگر').click()
 assert.equal(await root().getByLabel('هدف ماه').inputValue(),'301')
 await next()
 await root().getByText('پیش‌نویس رمزدار ذخیره شد.').waitFor()
 await p.close();p=await context.newPage()
 await unlock()
 await root().getByLabel('چرخ سالم').waitFor()
 for(const [who,shop,month] of [['account-000000002','1','1405/01'],['account-000000001','2','1405/01'],['account-000000001','1','1405/02']]){
  account=who;await unlock(shop,month)
  await btn('انتخاب همهٔ روزها').waitFor()
  await root().getByText('پیش‌نویس رمزدار ذخیره شد.').waitFor()
 }
 await unlock();await root().getByLabel('چرخ سالم').waitFor()
 await root().locator('details summary').last().click()
 p.once('dialog',d=>d.accept())
 await btn('حذف پیش‌نویس مرورگر').click()
 await root().getByText('پیش‌نویس مرورگر حذف شد.').waitFor()
 assert.deepEqual(writes,[])
 console.log('PASSED monthly recovery and isolation',width)
 await context.close()
}
await browser.close();await server.close()