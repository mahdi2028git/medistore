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

import {readFileSync} from 'node:fs'
import {unzipSync,strFromU8,strToU8,zipSync} from 'fflate'
const rows=[1,2,1,0].map((shop,i)=>({shop,name:'مدل'+i,code:'00'+i,basis:i===2?'ست':'عدد'}))
for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:900}})
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>console.log('Error:',e.message))
 p.on('console',m=>{if(m.type()==='error')console.log('Error:',m.text().slice(0,250))})
 const posts=[]
 p.on('request',r=>{if(r.method()!=='GET')posts.push(r.method())})
 await p.route('**/api/admin/session',r=>r.fulfill({json:{role:'admin'}}))
 await p.route('**/api/admin/saba-planner-goods',r=>r.fulfill({json:{rows}}))
 await p.route('**/dashboard/saba-production-planner/',r=>r.fulfill({contentType:'text/html',body:'<html dir="rtl"><div id="saba-goods"></div><script type="module" src="/saba-planner-goods.mjs"></script></html>'}))
 for(const [i,n] of ['۱','۲'].entries()){
  await p.goto(origin+'/dashboard/saba-production-planner/')
  await p.locator('#saba-goods summary').first().click()
  await p.getByText('فرم روزانه کارگاه '+n).click()
  await p.waitForURL('**/dashboard/saba-capacity-survey?workshop='+(i+1))
  await p.locator('.daily article').waitFor()
  assert.match(await p.locator('.daily article h3').first().innerText(),new RegExp('کارگاه '+n))
  assert.match(await p.locator('.daily input').first().inputValue(),/^14\d\d\//)
  if(i===0){
   await p.locator('.daily article select').first().selectOption('002')
   const item=p.locator('.daily article section').first()
   await item.getByLabel('ست سالم واقعاً تکمیل‌شده').fill('۴۰۰')
   for(const [k,n] of ['گان','شلوار','کلاه'].entries()){
    await item.getByText('افزودن جزء روز').click()
    await item.locator('label').filter({hasText:/^\s*جزء\s*$/}).last().locator('input').fill(n)
    await item.getByLabel('نیاز هر ست').last().fill('1')
    await item.getByLabel('تعداد سالم جزء').last().fill(['1000','600','400'][k])
   }
   await item.getByLabel('اندازهٔ تأییدشدهٔ بسته').fill('۱۰۰')
   await item.getByLabel('بستهٔ کامل واقعی').fill('۴')
   assert.match(await item.innerText(),/ست قابل عرضه ۴۰۰/)
   assert(!((await item.innerText()).includes('نیمه‌ساخته')))
  }
  console.log('PASSED direct workshop',i+1,width)
 }
 await p.goto(origin+'/dashboard/saba-production-planner/')
 await p.locator('#saba-goods summary').first().click()
 const panel=p.locator('#saba-goods')
 await panel.locator('#pick').selectOption('000')
 await panel.locator('#lineFilm summary').click()
 await panel.getByText(/مسیر این مدل هنوز ثبت نشده/).waitFor()
 await panel.locator('#lineFilm summary').click()
 const filmPage=await browser.newPage({viewport:{width,height:900},reducedMotion:width===360?'reduce':'no-preference'})
 filmPage.setDefaultTimeout(8500)
 await filmPage.route('**/api/admin/saba-planner-goods',r=>r.fulfill({json:{rows:[{shop:2,code:'4129999',name:'لباس بیمار زنانه نمونه',basis:'عدد'},{shop:2,code:'3109999',name:'رول ملحفه نمونه',basis:'عدد'}]}}))
 await filmPage.route('**/dashboard/saba-production-planner/',r=>r.fulfill({contentType:'text/html',body:'<html dir="rtl"><div id="saba-goods"></div><script type="module" src="/saba-planner-goods.mjs"></script></html>'}))
 await filmPage.goto(origin+'/dashboard/saba-production-planner/#estimate')
 const movie=filmPage.locator('#saba-goods')
 await movie.locator('#pick').selectOption('4129999')
 await movie.locator('#lineFilm summary').click()
 await movie.locator('.track button').first().waitFor()
 assert.equal(await movie.locator('.track button').count(),4)
 if(width===360)assert(await movie.locator('.play').isHidden())
 else{
  await movie.locator('.lineGuide h3').filter({hasText:'دوخت و دکمه‌زنی'}).waitFor()
  await movie.locator('.play').click()
 }
 await movie.locator('.track button').last().click()
 assert.match(await movie.locator('.lineGuide h3').innerText(),/بسته‌بندی/)
 await movie.locator('.track button').first().click()
 assert.match(await movie.locator('.lineGuide h3').innerText(),/برشکار/)
 await movie.locator('#pick').selectOption('3109999')
 await movie.locator('#lineFilm summary').click()
 await movie.locator('.track button').first().waitFor()
 assert.equal(await movie.locator('.track button').count(),2)
 assert(!((await movie.locator('.track').innerText()).includes('دوخت')))
 assert(await filmPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await filmPage.close()
 console.log('PASSED film',width)
 for(const [key,value] of Object.entries({qty:'۱۰۰۰',start:'1405/01/01',due:'۱۴۰۵/۰۱/۰۳',holidays:'1405/01/02',shift:'450',power:'0',stop:'0',busy:'0'}))await panel.locator('#'+key).fill(value)
 await panel.locator('#mode').selectOption('plan')
 await panel.locator('#setupIncluded').check()
 await panel.locator('#steps input[name=name]').fill('دوخت')
 await panel.locator('#steps input[name=rate]').fill('450')
 await panel.locator('#routeOK').check()
 await panel.locator('#calendarOK').check()
 console.log('PROBE deadline',await panel.locator('#result').innerText())
 assert.match(await panel.locator('#result').innerText(),/۹۰۰ عدد · کسری ۱۰۰/)
 await panel.locator('#scenarios summary').first().click()
 await panel.locator('[data-k=extra]').fill('30')
 assert.match(await panel.locator('.forecast').innerText(),/ثبت نشده/)
 await panel.locator('#sale summary').click()
 await panel.locator('#currency').selectOption('تومان')
 await panel.locator('#pricing').selectOption('manual')
 for(const [k,v] of Object.entries({manual:'120',freight:'0',discount:'0',tax:'0',validUntil:'۱۴۱۰/۰۱/۰۱'}))await panel.locator('#'+k).fill(v)
 const offer=await panel.locator('#offer').inputValue()
 assert.match(offer,/تومان/)
 assert.doesNotMatch(offer,/دوخت|گلوگاه|ساخت|سود|پارچه/)
 assert(await panel.locator('#copyQuote').isEnabled())
 await panel.locator('#inputs summary').click()
 await panel.locator('#materialAdd').click()
 for(const [k,v] of Object.entries({name:'پارچه',unit:'متر',per:'1',extra:'0',free:'0',incoming:'0',lot:'100'}))await panel.locator('#materials input[name='+k+']').fill(v)
 assert.match(await panel.locator('#result').innerText(),/خرید برآوردی ۱٬۰۰۰/)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await panel.locator('#cutAdd').click()
 for(const [k,v] of Object.entries({name:'قطعه نمونه',each:'2',yield:'50',minutes:'2',layers:'5',width:'77'}))await panel.locator('#cuts input[name='+k+']').fill(v)
 await panel.locator('#detailPanel summary').first().click()
 await panel.locator('.tiles button').first().click()
 assert.match(await panel.locator('.focus').innerText(),/پاس دستگاه ۴۰/)
 await panel.locator('.theme').check()
 assert(await panel.locator('.technical.light').isVisible())
 await panel.locator('.toFilm').click()
 await panel.locator('.lineGuide .note').waitFor()
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 console.log('PASSED detailed diagram',width)
 await p.getByText('ثبت روزانه و برآورد تولید').click()
 await p.waitForURL('**/dashboard/saba-capacity-survey')
 await p.locator('.switch button').first().click()
 await p.locator('.daily article select').first().selectOption('000')
 const download=p.waitForEvent('download')
 await p.getByText('دانلود اکسل نمونه').click()
 const buf=readFileSync(await (await download).path())
 function fill(duplicate=false,formula=false,old=false){
  const book=unzipSync(old?readFileSync('public/old.xlsx'):buf)
  const all=[[['۱','۰۰۰','','مدل0','عدد'],['2','001','','مدل1','عدد']],[['1','000','','۱۴۰۴/۱۲/۲۹','۰','','','','بله'],['2','001','','1404/12/29','420','2','','','بله']],[['1','000','','1404/12/29','1','دوخت','P','120']],[['1','000','','1404/12/29','1','بدون توقف','0']]]
  if(old)all[1][0][7]='777'
  else{
   for(const a of all[1])a.splice(7,1)
   all[1][0][7]='خیر'
   all[3][0].push('۳۰')
   all[0].push(['1','002','','مدل2','ست'])
   all[1].push(['1','002','','1404/12/29','۴۰۰','','','بله','۱۰۰','۴'])
   all.push(['گان','شلوار','کلاه'].map((name,i)=>['1','002','','1404/12/29',name,'1',['1000','600','400'][i]]))
  }
  if(duplicate)all[2].push(all[2][0])
  all.forEach((data,i)=>{
   const path='xl/worksheets/sheet'+(i+2)+'.xml'
   let xml=strFromU8(book[path])
   const x=xml.includes('<x:row')?'x:':''
   const content=data.map((row,j)=>'<'+x+'row r="'+(j+2)+'">'+row.map((v,k)=>'<'+x+'c r="'+String.fromCharCode(65+k)+(j+2)+'" t="inlineStr">'+(formula?'<'+x+'f>1</'+x+'f>':'')+'<'+x+'is><'+x+'t>'+v+'</'+x+'t></'+x+'is></'+x+'c>').join('')+'</'+x+'row>').join('')
   const out=xml.replace(/(<(?:x:)?sheetData[^>]*>[\s\S]*?<\/(?:x:)?row>)[\s\S]*?(<\/(?:x:)?sheetData>)/,'$1'+content+'$2')
   assert.notEqual(xml===out,true,xml.slice(0,450))
   book[path]=strToU8(out)
  })
  return Buffer.from(zipSync(book))
 }
 const upload=async buffer=>{
  await p.locator('.excel input[type=file]').setInputFiles({name:'data.xlsx',mimeType:'application/octet-stream',buffer})
  await p.locator('.excel .review,.excel [role=status]:not(:empty)').first().waitFor()
  console.log('PROBE', (await p.locator('.excel').innerText()).slice(-480))
 }
 await upload(Buffer.from('invalid'))
 await upload(fill(false,true))
 assert.match(await p.locator('.excel').innerText(),/ماکرو/)
 await upload(fill(true))
 assert.match(await p.locator('.excel').innerText(),/تکراری/)
 await upload(fill(false,false,true))
 assert(!((await p.locator('.review').innerText()).includes('777')))
 assert(await p.getByText('تأیید و ورود به دفتر').isEnabled())
 await upload(fill())
 await p.locator('.excel input[type=checkbox]').check()
 await p.getByText('تأیید و ورود به دفتر').click()
 await p.getByText('ظرفیت و امکان تحویل').click()
 assert.equal(await p.locator('.model').count(),3)
 assert.deepEqual(await p.locator('.output td:nth-child(3)').allTextContents(),['۰','۴۰۰','۴۲۰'])
 assert.equal(await p.locator('.output td:nth-child(4)').first().textContent(),'—')
 assert.match(await p.locator('.output').first().innerText(),/برق ۳۰/)
 assert.match(await p.locator('.output').nth(1).innerText(),/۴۰۰ · ۱۰۰ \/ ۴ · ۴ · ۴۰۰/)
 const save=p.waitForEvent('download')
 p.once('dialog',d=>d.accept())
 await p.getByText('خروجی اکسل روزهای نهایی').click()
 await upload(readFileSync(await (await save).path()))
 assert.match(await p.locator('.excel').innerText(),/از قبل/)
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 await p.evaluate(()=>window.print=()=>window.printed=true)
 await p.getByText('چاپ گزارش تولید').click()
 assert(await p.evaluate(()=>window.printed))
 await p.emulateMedia({media:'print'})
 assert(await p.locator('.survey').isHidden())
 assert(await p.locator('.reports').isVisible())
 assert((await p.pdf({preferCSSPageSize:true})).length>5000)
 assert.deepEqual(posts,[])
 console.log('PASSED',width)
 await p.close()
}
await browser.close();await server.close()
import {report,delivery} from './shared/saba-report.mjs'
const model={shop:'1',code:'000',name:'مدل0',unit:'عدد',days:['1405/01/01','1405/01/03','1405/01/04'],calendarOK:true,routeOK:true,material:'کافی',parts:[],logs:[],steps:[{name:'دوخت',people:'P',machines:'دستی',time:450,other:0,base:450,rate:450,power:0}],actual:[{date:'1404/12/28',good:400,comparable:true},{date:'1404/12/29',good:500,comparable:true}]}
const fixture={start:'1405/01/01',jobs:[model],resources:[{id:'P',type:'نفر',skill:'دوخت',status:'فعال',start:'08:00',end:'16:00',rest:30,absence:0}]}
const runReport=()=>report(fixture,rows)[0]
assert.deepEqual(runReport().monthly,[1200,1350])
assert.equal(delivery(runReport(),fixture.start,'1405/01/04','1000',['2','3','4','5','0'],fixture.start).finish,'1405/01/04')
model.shop='2';model.code='4129999';model.name='لباس بیمار زنانه نمونه';rows[1].code=model.code;rows[1].name=model.name;model.steps[0].name='دوخت و دکمه‌زنی'
assert.equal(report(fixture,rows)[1].p.withPower.daily,450)
model.steps.push({...model.steps[0],name:'دوخت'})
assert.equal(report(fixture,rows)[1].monthly,null)
model.steps.pop();rows[1].code='001';model.name='مدل0';model.shop='1';model.code='000';model.steps[0].name='دوخت'
model.steps[0].power=30
model.logs=[{date:'1404/12/27',stage:'دوخت',shift:'صبح',cause:'بدون توقف',powerLost:30,stop:0}]
assert.equal(runReport().p.withPower.daily,420)
model.steps[0].power=90
assert.deepEqual(runReport().monthly,[1080,1080])
model.steps[0].power=null
assert.equal(runReport().monthly,null)
model.steps[0].power=0
fixture.jobs.push({...model,shop:'2',code:'001'})
assert.equal(runReport().monthly,null)
console.log('PASSED production range, power, shared resources')
