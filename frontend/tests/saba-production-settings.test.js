import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {normalizeProductionPlan,finalPlannerGoods,validPlanScope} from '../shared/saba-production-settings.mjs'
import {savedProductionPlan,saveProductionPlan} from '../server/utils/saba-production-settings.js'
const catalog=[{shop:1,code:'3010002',name:'گان',basis:'عدد'},{shop:1,code:'4010001',name:'ست',basis:'ست'},{shop:1,code:'3020005',name:'جزء شلوار',basis:'عدد'},{shop:2,code:'4200001',name:'کیف',basis:'عدد'}]
const month='1405/10',shop='1',today='1405/10/05',row={code:'3010002',unit:'عدد',name:'نام جعلی',regular:'۰',special:0,submitted:true,actual:{[today]:{finish:0,cut:0,finishVerified:true}}},input={from:today,closed:['1405/10/16'],rows:[row],allocationsConfirmed:false}
function db(){const sql=new DatabaseSync(':memory:');return {prepare(statement){let args=[];const q={bind(...v){args=v;return q},async first(){return sql.prepare(statement).get(...args)},async run(){return {meta:{changes:Number(sql.prepare(statement).run(...args).changes)}}}};return q}}}
test('exact valid scope; excludes known components; normalizes zero and authoritative names',()=>{
 assert.ok(validPlanScope(month,shop));assert.equal(validPlanScope('1405/13',shop),false)
 assert.deepEqual(finalPlannerGoods(catalog,shop).map(g=>g.code),['3010002','4010001'])
 const plan=normalizeProductionPlan(input,month,shop,catalog,today)
 assert.equal(plan.rows[0].name,'گان');assert.equal(plan.rows[0].regular,0);assert.equal(plan.rows[0].actual[today].finish,0);assert.equal(plan.rows[0].openingCut,null)
 for(const bad of [{...row,code:'4200001'},{...row,code:'3020005'},{...row,unit:'ست'},{...row,regular:-1},{...row,actual:{'1405/10/06':{finish:10,finishVerified:true}}},{...row,actual:{[today]:{finishVerified:true}}}])assert.throws(()=>normalizeProductionPlan({...input,rows:[bad]},month,shop,catalog,today))
 assert.throws(()=>normalizeProductionPlan({...input,closed:['1405/11/01']},month,shop,catalog,today))
 assert.throws(()=>normalizeProductionPlan({...input,rows:[row,row]},month,shop,catalog,today))
})
test('manager plan is persisted by exact month/workshop and revision; no overwrite by stale client',async()=>{
 const d=db(),plan=normalizeProductionPlan(input,month,shop,catalog,today)
 assert.equal(await savedProductionPlan(d,month,shop),null)
 const p=await saveProductionPlan(d,month,shop,0,plan,'2026-12-24T00:00:00Z');assert.equal(p.revision,1)
 assert.equal((await savedProductionPlan(d,month,shop)).plan.rows[0].regular,0)
 assert.equal(await savedProductionPlan(d,'1405/11',shop),null);assert.equal(await savedProductionPlan(d,month,'2'),null)
 assert.equal(await saveProductionPlan(d,month,shop,0,{...plan,rows:[]}),null)
 const next=await saveProductionPlan(d,month,shop,1,{...plan,closed:[]});assert.equal(next.revision,2)
 assert.deepEqual((await savedProductionPlan(d,month,shop)).plan.closed,[])
})
test('manager write route verifies admin and same-origin before DB access',async()=>{
 const raw=readFileSync(new URL('../server/api/admin/saba-production-settings.put.js',import.meta.url),'utf8')
 const run=new Function('defineEventHandler','requireCatalogAdmin','getMethod','readBody','createError','validPlanScope',raw.replace(/^import .*$/gm,'').replace('export default','return'))(f=>f,async(e,write)=>{assert.equal(write,true);if(!e.admin||!e.origin)throw Error('forbidden')},()=> 'PUT',e=>e.body,e=>Object.assign(Error('http'),e),validPlanScope)
 await assert.rejects(run({admin:false,origin:true}),/forbidden/)
 await assert.rejects(run({admin:true,origin:false}),/forbidden/)
 await assert.rejects(run({admin:true,origin:true,body:{month:'1405/13',workshop:'1',expectedRevision:0,plan:input}}),{statusCode:400})
})
test('manager page permits active Saba manager only, not ordinary workshop worker',async()=>{
 const raw=readFileSync(new URL('../server/middleware/saba-survey.js',import.meta.url),'utf8')
 const run=new Function('defineEventHandler','getRequestURL','currentImedAdmin','setHeader','sendRedirect','requireInternalProduction','requireSabaPlanningManager','createError',raw.replace(/^import .*$/gm,'').replace('export default','return'))(f=>f,e=>e,e=>e.admin,(e,k,v)=>e.cache=v,()=>{},async e=>{if(!e.scope)throw Object.assign(Error('forbidden'),{statusCode:403});return e.scope},async e=>{if(!e.scope?.manager)throw Object.assign(Error('forbidden'),{statusCode:403});return e.scope},e=>Object.assign(Error('forbidden'),e))
 const pathname='/dashboard/saba-production-settings'
 await assert.rejects(run({pathname}),{statusCode:403})
 await assert.rejects(run({pathname,scope:{manager:false,allowed:['1']}}),{statusCode:403})
 assert.equal(await run({pathname,scope:{manager:true,allowed:['1','2']}}),undefined)
})
