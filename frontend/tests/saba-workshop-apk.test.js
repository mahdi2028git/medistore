import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
const src=fs.readFileSync(new URL('../server/api/admin/saba-workshop-apk.get.js',import.meta.url),'utf8').replace(/^import .*\n/gm,'').replace('export default defineEventHandler(async event=>','return (async event=>')
const bytes=Buffer.from('PKsynthetic fixture only')
const sha=createHash('sha256').update(bytes).digest('hex')
function setup(admin,corrupt=false){
 const h={},queries=[]
 const db={prepare:sql=>{queries.push(sql);return {first:async()=>({sha,size:bytes.length,part_count:1}),all:async()=>({results:[{},{}]}),bind:()=>({all:async()=>({results:[{idx:0,data:(corrupt?Buffer.from('PKcorrupt'):bytes).toString('base64')}]})})}}}
 const handler=new Function('requireSabaPlanningManager','getDB','createError','setHeader',src)(async()=>({manager:true,admin}),()=>db,e=>Object.assign(Error(e.statusMessage),e),(_,k,v)=>h[k]=v)
 return {handler,h,queries}
}
test('download denies non-admin before private bytes, checks integrity and no-store',async()=>{
 let t=setup(false);await assert.rejects(()=>t.handler({}),e=>e.statusCode===403);assert.equal(t.queries.length,0)
 t=setup(true,true);await assert.rejects(()=>t.handler({}),e=>e.statusCode===503)
 t=setup(true);assert.deepEqual(await t.handler({}),bytes);assert.equal(t.h['Cache-Control'],'private, no-store');assert.equal(t.h['Content-Type'],'application/vnd.android.package-archive')
})
test('native APK no bridge, no file access, only correct route and both modes',()=>{
 const java=fs.readFileSync(new URL('../../android/saba-workshop/app/src/main/java/ir/saba/workshop/MainActivity.java',import.meta.url),'utf8')
 assert.match(java,/https:\/\/meditoos\.ir\/workshop-daily-report/);assert.match(java,/open\("calculator"\)/);assert.match(java,/open\("report"\)/);assert.doesNotMatch(java,/addJavascriptInterface|onReceivedSslError|\.proceed\(/);assert.match(java,/setAllowFileAccess\(false\)/)
})

import {workshopLoginReturn,workshopLoginHref} from '../shared/saba-workshop-login.mjs'
test('safe login return keeps exact workshop mode and rejects arbitrary redirect targets',()=>{
 assert.equal(workshopLoginReturn({next:'workshop-daily-report',mode:'calculator',workshop:'1'}),'/workshop-daily-report?mode=calculator&workshop=1')
 assert.equal(workshopLoginHref('report','2',true),'/login?next=workshop-daily-report&mode=report&workshop=2')
 for(const next of ['https://evil.invalid','//evil.invalid','/dashboard','account'])assert.equal(workshopLoginReturn({next}),null)
 assert.equal(workshopLoginReturn({next:'workshop-daily-report',mode:'https://evil.invalid',workshop:'3'}),'/workshop-daily-report?mode=report')
 assert.equal(workshopLoginReturn({next:'workshop-daily-report',mode:'calculator',workshop:'1',production:'1'}),'/production/workshop-report?mode=calculator&workshop=1')
 assert.equal(workshopLoginHref('report','2'),'/login?next=workshop-daily-report&mode=report&workshop=2&production=1')
 const page=fs.readFileSync(new URL('../pages/workshop-daily-report.vue',import.meta.url),'utf8')
 assert.match(page,/switchScreen\('calculator'\)/);assert.match(page,/switchScreen\('report'\)/);assert.match(page,/screen.value==='report'\)await persistDraft\(\)/)
 assert.match(page,/history.replaceState\(null,'',location.pathname\+location.search\)/)
})
