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
test('public catalog and order validation share goods source',()=>{
 for(const path of ['frontend/server/api/products.get.js','frontend/server/api/orders.post.js']) assert.match(read(path),/import \{sabaGoods\}/)
 assert.match(read('frontend/server/api/orders.post.js'),/catalog\.has\(x\.product_id\)/)
 assert.match(read('frontend/server/api/orders.post.js'),/if\(!user\)/)
})
test('schema does not replace existing databases or tables',()=>{
 const sql=read('backend/schema.sql')
 assert.doesNotMatch(sql,/\b(DROP|TRUNCATE|DELETE)\b/i)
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
test('Separate 23 approved GTIN models and Sepidar goods; no duplicate IDs',()=>{assert.equal(registeredCatalog.length,23);assert.equal(sabaGoods.length,290);assert.equal(new Set([...registeredCatalog,...sabaGoods].map(p=>p.id)).size,313);assert.ok(registeredCatalog.every(p=>p.kind==='gtin'&&/^\\d{13,14}$/.test(p.gtin)));assert.ok(sabaGoods.every(p=>p.kind==='goods'&&p.code));assert.ok(sabaGoods.some(p=>p.orderable===false))})
