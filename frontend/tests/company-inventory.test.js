import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sabaReport,mihanReport} from '../server/inventory/read.mjs'

const source=path=>readFileSync(new URL('../server/'+path,import.meta.url),'utf8').replace(/^import .*$/gm,'').replace('export default ','return ')
const createError=info=>Object.assign(Error(),info)
const guard=new Function('currentImedAdmin','setHeader','createError',source('utils/catalog-admin.js').replace('export async','async')+';return requireCatalogAdmin')(
 e=>e.admin,(e,k,v)=>{e.cache=v},createError)
function handler(company){
 const code=source('api/admin/'+company+'-inventory.get.js')
 const imports={requireCatalogAdmin:guard,defineEventHandler:f=>f,getCookie:e=>e.cookie,
  getRequestURL:e=>new URL('https://meditoos.ir/'+e.query),getMethod:e=>e.method,createError,
  readCatalog:async db=>db.catalog,sabaReport,mihanReport}
 return new Function(...Object.keys(imports),code)(...Object.values(imports))
}
const event=env=>({admin:true,cookie:'x'.repeat(64),method:'GET',query:'',context:{cloudflare:{env}}})
for(const company of ['saba','mihan']){
 test(company+' rejects unauthenticated, writes and company overrides before reading',async()=>{
  const read=handler(company)
  for(const [changes,statusCode] of [[{admin:false},403],[{method:'POST'},405],[{query:'?company=other'},400]]){
   const e=Object.assign(event(null),changes)
   await assert.rejects(read(e),{statusCode})
   assert.equal(e.cache,'private, no-store')
  }
 })
}
test('Saba only reads Livo quantities with zero distinct from no record',async()=>{
 const DB={catalog:[{id:1,name:'A',code:'01',unit:'عدد'},{id:2,name:'B'}],
  prepare(sql){assert.equal(sql,'SELECT product_id,quantity,updated_at FROM livo_stock')
   return {all:async()=>({results:[{product_id:1,quantity:0,updated_at:'2026-01-02'}]})}}}
 const r=await handler('saba')(event({DB,get IMED_MANAGER(){throw Error('wrong company')}}))
 assert.deepEqual(r.rows.map(x=>x.quantity),[0,null])
 assert.equal(r.snapshot,'2026-01-02')
 assert.equal(r.rows[0].code,'01')
})
test('Mihan only reads authenticated graph, preserves snapshot and never returns invoices',async()=>{
 const IMED_MANAGER={fetch:async req=>{
  assert.equal(req.url,'https://meditoos.ir/api/mihan-graph')
  assert.equal(req.method,'GET')
  assert.equal(req.headers.get('cookie'),'imed_session='+'x'.repeat(64))
  return Response.json({source:'database',summary:{snapshot:'1405/09/20'},invoice:['private'],allocation:['private'],
   stock:[{irc:'012',inventory_code:'09',item_name:'A',remaining:0,customer:'private'},
    {remaining:''},{remaining:11,missing_from_snapshot:true},{remaining:4}]})
 }}
 const r=await handler('mihan')(event({IMED_MANAGER,get DB(){throw Error('wrong company')}}))
 assert.deepEqual(r.rows.map(x=>x.quantity),[0,null,null,4])
 assert.equal(r.snapshot,'1405/09/20')
 assert.equal(r.rows[0].id,'09')
 assert.ok(!JSON.stringify(r).includes('private'))
 assert.equal(mihanReport({source:'saba-livo',stock:[]}),null)
 await assert.rejects(handler('mihan')(event({IMED_MANAGER:{fetch:async()=>new Response(null,{status:403})}})),{statusCode:403})
})
