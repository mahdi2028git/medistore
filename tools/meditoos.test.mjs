import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sabaGoods} from '../frontend/server/utils/saba-goods.js'
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('goods catalog unique, valid and independent of GTIN',()=>{
 assert.ok(sabaGoods.length>0)
 assert.equal(new Set(sabaGoods.map(p=>p.id)).size,sabaGoods.length)
 assert.ok(sabaGoods.every(p=>Number.isInteger(p.id)&&p.id>0&&p.name&&p.group))
 assert.ok(sabaGoods.every(p=>p.id<1000000))
})
test('public catalog and order validation share visibility model',()=>{for(const path of ['frontend/server/api/products.get.js','frontend/server/api/orders.post.js']) assert.match(read(path),/readCatalog/);assert.match(read('frontend/server/api/orders.post.js'),/publicCatalog\(await readCatalog\(getDB\(event\)\)\)\.filter\(p=>p\.orderable\)/);assert.match(read('frontend/server/api/orders.post.js'),/!catalog\.has\(x\.product_id\)/);assert.match(read('frontend/server/api/orders.post.js'),/if\(!user\)/)})
test('schema does not replace existing databases or tables',()=>{
 const sql=read('backend/schema.sql')
 // A foreign-key cascade describes behavior; it is not a migration statement.
 assert.doesNotMatch(sql.replace(/\bON\s+DELETE\s+CASCADE\b/gi,''),/\b(DROP|TRUNCATE|DELETE)\b/i)
 assert.match(sql,/CREATE TABLE IF NOT EXISTS/)
})
test('Android client same origin, no embedded credential or separate DB',()=>{
 const s=read('android/meditoos/app/src/main/java/ir/meditoos/store/MainActivity.java')
 assert.match(s,/https:\/\/meditoos\.ir\//)
 assert.match(s,/setAllowFileAccess\(false\)/)
 assert.match(s,/MIXED_CONTENT_NEVER_ALLOW/)
 assert.match(s,/h\.cancel\(\)/)
 assert.doesNotMatch(s,/addJavascriptInterface|SQLiteOpenHelper/)
})
test('IMED login paths are not prefixed twice',()=>{
 const src=read('frontend/server/utils/imed-integration.js')
 const a=src.indexOf('export function imedPath'),b=src.indexOf('function redirectTo')
 const rewrite=new Function("const IMED_PREFIX='/dashboard/imed-manager';"+src.slice(a,b).replaceAll('export function','function')+";return rewriteImedText")()
 const s=rewrite("fetch('/api'+path);cloudApi('/login/challenge');cloudApi('/login');location.href='/matching'")
 assert.match(s,/fetch\('\/dashboard\/imed-manager\/api'\+path\)/)
 assert.match(s,/cloudApi\('\/login\/challenge'\)/)
 assert.match(s,/cloudApi\('\/login'\)/)
 assert.match(s,/location.href='\/dashboard\/imed-manager'/)
})

import {registeredCatalog} from '../frontend/server/utils/registered-catalog.js'
test('Separate 23 approved GTIN models and Sepidar goods; no duplicate IDs',()=>{assert.equal(registeredCatalog.length,23);assert.equal(sabaGoods.length,290);assert.equal(new Set([...registeredCatalog,...sabaGoods].map(p=>p.id)).size,313);assert.ok(registeredCatalog.every(p=>p.kind==='gtin'&&/^\d{13,14}$/.test(p.gtin)));assert.ok(sabaGoods.every(p=>p.kind==='goods'&&p.code));assert.ok(sabaGoods.some(p=>p.orderable===false))})

import {parseRegistrationSheets,previewRegistrations,validGTIN} from '../frontend/utils/registration-import.js'
import {mergeCatalog,publicCatalog} from '../frontend/server/utils/catalog-control.js'
test('registration import detects status, keeps prior code and rejects numeric IRC',()=>{
 const old=mergeCatalog([],[],[]).filter(p=>p.kind==='gtin'),p=old[0]
 const data=parseRegistrationSheets([{sheet:'data',data:[['راهنما'],['شناسه درخواست','GTIN','IRC','وضعیت'],[p.id,p.gtin,'1234567890123456','تایید نهایی']]}])
 assert.equal(previewRegistrations(data,old)[0].errors.length,0)
 const invalid=parseRegistrationSheets([{sheet:'data',data:[['GTIN','IRC','وضعیت'],[p.gtin,1234567890123456,'تایید نهایی']]}])
 assert.ok(previewRegistrations(invalid,old)[0].errors.length)
 const cancelled=previewRegistrations([{id:p.id,status:'ابطال درخواست'}],old)[0]
 assert.equal(cancelled.gtin,p.gtin);assert.equal(cancelled.status,'cancelled')
 assert.ok(validGTIN(p.gtin))
})
test('visibility and registration are independent; cancelled products never publish',()=>{
 const p=registeredCatalog[0],base=mergeCatalog([],[],[])
 assert.equal(base.find(x=>x.id===p.id).featured,true)
 const hidden=publicCatalog(mergeCatalog([],[{product_id:p.id,visible:0,featured:0}],[]))
 assert.ok(!hidden.some(x=>x.id===p.id))
 const cancelled=publicCatalog(mergeCatalog([{id:p.id,name:p.name,gtin:p.gtin,status:'cancelled'}],[{product_id:p.id,visible:1,featured:1}],[]))
 assert.ok(!cancelled.some(x=>x.id===p.id))
 const fresh=mergeCatalog([{id:9999999,name:'Test',gtin:'4006381333931',status:'approved'}],[],[]).find(x=>x.id===9999999)
 assert.equal(fresh.visible,false)
})


test('IMED graph refresh and both XML downloads use the shared authenticated proxy',()=>{
 const src=read('frontend/server/utils/imed-integration.js')
 const a=src.indexOf('export function imedPath'),b=src.indexOf('function redirectTo')
 const rewrite=new Function("const IMED_PREFIX='/dashboard/imed-manager';"+src.slice(a,b).replaceAll('export function','function')+";return rewriteImedText")()
 const input="fetch('/api/mihan-graph?ts='+Date.now());call('/api/mihan-xml-review');call('/api/mihan-cycle-reference',{names,codes})"
 const expected="fetch('/dashboard/imed-manager/api/mihan-graph?ts='+Date.now());call('/dashboard/imed-manager/api/mihan-xml-review');call('/dashboard/imed-manager/api/mihan-cycle-reference',{names,codes})"
 assert.equal(rewrite(input),expected)
 assert.equal(rewrite(expected),expected)
 assert.match(src,/currentImedAdmin\(event\)/)
 assert.match(src,/origin.*نامعتبر/)
 assert.match(src,/\/assets\/mihan-graph\.js/)
})
