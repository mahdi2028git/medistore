import {chromium} from 'playwright'
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {saveLocal} from './shared/saba-local.mjs'
writeFileSync('index.html',`<html dir="rtl"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div>
<script type="module">
import {createApp,computed,ref,onMounted} from 'vue'
import './assets/main.css'
Object.assign(window,{computed,ref,onMounted,definePageMeta:()=>{},useHead:()=>{},$fetch:async url=>fetch(url).then(r=>r.json())})
const page=location.pathname.endsWith('survey')?await import('/pages/saba-capacity-survey.vue'):await import('/pages/saba-capacity-report.vue')
createApp(page.default).mount('#app')
</script></html>`)
const server=await createServer({plugins:[vue()],server:{host:'127.0.0.1',port:5173}})
await server.listen()
const origin='http://127.0.0.1:5173'
const browser=await chromium.launch({channel:'chrome'})
const start='1404/12/29',pass='only for fixture 123'
const make=(shop,name)=>({shop,name,code:name,unit:'عدد',estimate:600,steps:[{name:'دوخت',people:'P',machines:'M',time:120,other:0,base:120,rate:500,power:0}],actual:[],logs:[],days:[start,'1405/01/01'],calendarOK:true,routeOK:true,material:'کافی',parts:[]})
const resources=['P','M'].map((id,i)=>({id,type:i?'ماشین':'نفر',skill:'دوخت',status:'فعال',start:'08:00',end:'16:00',rest:60,absence:60}))
const jobs=[make('1','گان بیمار تک'),make('2','رول ملحفه'),make('2','اسکراب')]
jobs[2].unit='ست'
jobs[2].parts=[1000,600,400].map((good,i)=>({name:['گان','شلوار','کلاه'][i],good,perSet:1}))
jobs[0].actual=[{date:start,good:450,comparable:true}]
jobs[0].logs=[{date:start,shift:'صبح',stage:'دوخت',cause:'برق',kind:'ناگهانی',impact:'جزئی',off:'11:00',on:'12:00',stop:15}]
jobs[0].steps[0].power=15
jobs[1].steps[0].power=null
const file=await saveLocal({version:1,saved:start,start,resources,jobs},pass)
try{
for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:820}})
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>console.log('Error:',e.message))
 p.on('dialog',d=>d.accept())
 await p.route('**/api/admin/saba-capacity**',r=>r.fulfill({json:{products:[]}}))
 await p.route('**/api/admin/session',r=>r.fulfill({json:{role:'admin'}}))
 await p.goto(origin+'/dashboard/saba-capacity-report')
 await p.locator('a[href="/dashboard/saba-capacity-survey"]').click()
 const el=p.locator('#saba-survey')
 const click=t=>el.getByRole('button',{name:t}).first().click()
 const fit=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
 await el.locator('.storage summary').click()
 await el.locator('input[type=password]').fill(pass)
 await el.locator('input[type=file]').setInputFiles({name:'test.saba',mimeType:'application/octet-stream',buffer:Buffer.from(await file.arrayBuffer())})
 await el.getByText(/باز شد/).waitFor()
 await fit()
 await click(/۴ ·/)
 const report=el.locator('.sheet').last()
 const body=await report.innerText()
 for(const token of ['گان بیمار تک','رول ملحفه','اسکراب','۴۰۰','۴۳۷','چندمهارته','نیازمند داده','۱۴۰۵/۰۱/۰۶','تعطیل'])assert.ok(body.includes(token),token)
 await fit()
 await click(/۳ ·/)
 const daily=el.locator('.daily')
 await daily.getByLabel('تاریخ شمسی روز کاری').fill('۱۴۰۴/۱۲/۲۹')
 await click(/کارگاه ۱ ·/)
 await click(/۲. شیفت و توقف/)
 assert.match(await daily.innerText(),/مدت قطع شبکه.*۶۰.*۱۵/)
 await fit()
 await click(/بازگشایی برای اصلاح/)
 await click(/۱. کالاها/)
 await daily.getByLabel('سالم نهایی روز').fill('۴۵۰')
 await daily.getByLabel(/روز کامل با/).check()
 await click(/۳. مرور/)
 await click(/ثبت نهایی همین/)
 await click(/کارگاه ۲ ·/)
 await click(/افزودن رول ملحفه/)
 await click(/افزودن اسکراب/)
 await daily.getByLabel('سالم نهایی روز').first().fill('0')
 await daily.getByLabel('سالم نهایی روز').last().fill('25')
 assert.match(await daily.innerText(),/کارگاه ۱ · نهایی/)
 assert.match(await daily.innerText(),/کارگاه ۲ · پیش‌نویس/)
 await click(/کارگاه ۱ ·/)
 assert.equal(await daily.getByLabel('سالم نهایی روز').inputValue(),'450')
 await click(/کارگاه ۲ ·/)
 assert.equal(await daily.getByLabel('سالم نهایی روز').count(),2)
 await click(/۳. مرور/)
 await click(/ثبت نهایی همین/)
 await fit()
 await click(/۲ ·/)
 await fit()
 await el.getByLabel(/دقیقه رزرو/).fill('۱۲۱')
 await click(/۴ ·/)
 assert.match(await report.innerText(),/تداخل ظرفیت/)
 await click(/۲ ·/)
 await el.getByLabel(/دقیقه رزرو/).fill('۱۲۰')
 await click(/۴ ·/)
 assert.match(await report.innerText(),/۴۵۰/)
 await el.locator('input[type=password]').fill(pass)
 const dl=p.waitForEvent('download')
 await click('دریافت نسخهٔ نهایی')
 const saved=await dl
 await el.locator('input[type=password]').fill(pass)
 await el.locator('input[type=file]').setInputFiles(await saved.path())
 await el.getByText('ویرایش در نسخهٔ جدید').waitFor()
 await p.emulateMedia({media:'print'})
 assert.ok(await el.locator('.print-only').isVisible())
 console.log('PASSED',width)
 await p.close()
}
}finally{await browser.close();await server.close()}
