import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
const src=fs.readFileSync(new URL('../server/routes/downloads/production.apk.js',import.meta.url),'utf8').replace(/^import .*\n/gm,'').replace('export default defineEventHandler(async event=>','return (async event=>')
const bytes=Buffer.from('PKsynthetic fixture only')
const sha=createHash('sha256').update(bytes).digest('hex')
function setup({corrupt=false,missing=false}={}){
 const h={},queries=[]
 const db={prepare:sql=>{queries.push(sql);return {first:async()=>({sha,size:bytes.length,part_count:1}),all:async()=>({results:missing?[]:[{},{}]}),bind:()=>({all:async()=>({results:[{idx:0,data:(corrupt?Buffer.from('PKcorrupt'):bytes).toString('base64')}]})})}}}
 const handler=new Function('getDB','createError','setHeader',src)(()=>db,e=>Object.assign(Error(e.statusMessage),e),(_,k,v)=>h[k]=v)
 return {handler,h,queries}
}
test('production installer reads only its own verified bytes, fails closed if missing or corrupted',async()=>{
 for(const mode of [{corrupt:true},{missing:true}]){const t=setup(mode);await assert.rejects(()=>t.handler({}),e=>e.statusCode===503)}
 const t=setup();assert.deepEqual(await t.handler({}),bytes);assert.equal(t.h['Content-Type'],'application/vnd.android.package-archive');assert.match(t.h['Content-Disposition'],/saba-production.apk/);assert.ok(t.queries.every(q=>q.includes('saba_production_apk')))
})
test('new independent native app opens production, isolates same-origin access and supports selection',()=>{
 const java=fs.readFileSync(new URL('../../android/saba-production/app/src/main/java/ir/saba/production/MainActivity.java',import.meta.url),'utf8')
 const gradle=fs.readFileSync(new URL('../../android/saba-production/app/build.gradle',import.meta.url),'utf8')
 assert.match(gradle,/applicationId 'ir.saba.production'/)
 assert.match(java,/HOME = "https:\/\/meditoos\.ir\/production"/);assert.match(java,/web.loadUrl\(HOME\)/)
 assert.match(java,/setAllowFileAccess\(false\)/);assert.match(java,/MIXED_CONTENT_NEVER_ALLOW/);assert.match(java,/onShowFileChooser/);assert.match(java,/"content".equals\(uri.getScheme\(\)\)/)
 assert.doesNotMatch(java,/addJavascriptInterface|onReceivedSslError|\.proceed\(/)
 const page=fs.readFileSync(new URL('../pages/production.vue',import.meta.url),'utf8')
 assert.ok(page.indexOf('href="/downloads/production.apk"')>page.indexOf('</main>'))
})
