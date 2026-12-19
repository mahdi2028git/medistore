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
const rows=[1,2,1,0].map((shop,i)=>({shop,name:'مدل'+i,code:'00'+i,basis:'عدد'}))
for(const width of [360,1280]){
 const p=await browser.newPage({viewport:{width,height:900}})
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>console.log('Error:',e.message))
 p.on('console',m=>{if(m.type()==='error')console.log('Error:',m.text().slice(0,250))})
 const posts=[]
 p.on('request',r=>{if(r.method()!=='GET')posts.push(r.method())})
 await p.route('**/api/admin/session',r=>r.fulfill({json:{role:'admin'}}))
 await p.route('**/api/admin/saba-planner-goods',r=>r.fulfill({json:{rows}}))
 await p.goto(origin+'/dashboard/saba-capacity-survey')
 await p.locator('.switch button').first().click()
 await p.locator('.daily article select').first().selectOption('000')
 const download=p.waitForEvent('download')
 await p.getByText('دانلود اکسل نمونه').click()
 const buf=readFileSync(await (await download).path())
 function fill(duplicate=false,formula=false){
  const book=unzipSync(buf)
  const all=[[['۱','۰۰۰','','مدل0','عدد'],['2','001','','مدل1','عدد']],[['1','000','','۱۴۰۴/۱۲/۲۹','۰','','','','بله'],['2','001','','1404/12/29','420','2','','','بله']],[['1','000','','1404/12/29','1','دوخت','P','120']],[['1','000','','1404/12/29','1','بدون توقف','0']]]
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
 await upload(fill())
 await p.locator('.excel input[type=checkbox]').check()
 await p.getByText('تأیید و ورود به دفتر').click()
 await p.getByText('ظرفیت و امکان تحویل').click()
 assert.equal(await p.locator('.model').count(),3)
 assert.deepEqual(await p.locator('.output td:nth-child(3)').allTextContents(),['۰','۴۲۰'])
 assert.equal(await p.locator('.output td:nth-child(4)').first().textContent(),'—')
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