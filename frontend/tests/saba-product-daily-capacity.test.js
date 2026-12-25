import test from 'node:test'
import assert from 'node:assert/strict'
import {productDailyCapacity} from '../shared/saba-product-daily-capacity.mjs'
import {unifiedProductionReports} from '../server/utils/saba-unified-production-reports.js'
const scope={shop:'1',from:'1405/07/01',through:'1405/10/05',closed:['1405/10/01']}
const row=(id,date,quantity,changes={})=>({id,date,quantity,workshop:'1',code:'4010001',unit:'ست',stage:'finished',source:'history',status:'recorded',...changes})
test('synthetic final stage sample mean and observed range use only actual working days',()=>{
 const values=[['1405/09/01',100],['1405/09/02',200],['1405/09/03',300],['1405/09/04',400]]
 const rows=values.map(([date,qty],i)=>row('h'+i,date,qty));rows.push(row('holiday','1405/09/05',999),row('company','1405/10/01',999),row('cut','1405/09/02',5000,{stage:'cut'}),row('otherUnit','1405/09/02',123,{unit:'عدد'}),row('otherShop','1405/09/02',999,{workshop:'2'}))
 const r=productDailyCapacity(rows,scope).records.find(x=>x.unit==='ست')
 assert.equal(r.observedDays,4);assert.equal(r.total,1000);assert.equal(r.mean,250);assert.equal(r.lower,150);assert.equal(r.upper,350);assert.equal(r.peak,400)
})
test('approved native output enters only if authoritative and never doubles matched warehouse receipt',()=>{
 const date='1405/09/01',next='1405/09/02'
 const history={receipts:[{event_id:'1',workshop:'1',receipt_date:date,product_code:'4010001',product_name:'ست',display_unit:'ست',source_unit:'عدد',final_equivalent:1,center_code:'1005',receipt_quantity:100}]}
 const report=(date,id,quantity,status='approved',stage='pack')=>({recordId:id,date,source:'inbox',native:true,kind:'survey',status,rows:[{code:'4010001',name:'ست',unit:'ست',stage,quantity,recordId:id+':0'}]})
 const received={reports:[report(date,'A',100),report(next,'B',200),report(next,'C',999,'pending'),report(next,'D',999,'approved','cut')]}
 const unified=unifiedProductionReports(history,received,'1405/09','1')
 const r=productDailyCapacity(unified.rows,scope).records[0]
 assert.equal(r.observedDays,2);assert.equal(r.total,300);assert.equal(r.mean,150);assert.equal(r.overlapDays,1);assert.deepEqual(r.sources.sort(),['history','inbox'])
})
test('live source conflicts and too few observations are not invented as throughput',()=>{
 const source={source:'inbox',status:'approved'}
 const p=productDailyCapacity([row('a','1405/09/01',100,source),row('b','1405/09/01',150,{source:'website',status:'approved'}),row('c','1405/09/02',200,source),row('c','1405/09/02',200,source),row('pending','1405/09/03',10000,{...source,status:'pending'})],scope)
 assert.equal(p.partial,true);assert.equal(p.records[0].observedDays,1);assert.equal(p.records[0].ambiguousDays,1);assert.equal(p.records[0].mean,null);assert.equal(p.records[0].total,200)
})
test('same-day final receipt lines sum once by stable identity; invalid conflict is excluded',()=>{
 const p=productDailyCapacity([row('1','1405/09/01',40),row('2','1405/09/01',60),row('3','1405/09/02',200),row('3','1405/09/02',201),row('4','1405/09/03',300)],scope)
 assert.equal(p.partial,true);assert.equal(p.records[0].observedDays,2);assert.equal(p.records[0].total,400);assert.equal(p.records[0].mean,200)
})

import {readFileSync} from 'node:fs'
import {scopedWorkshop} from '../shared/saba-internal-access.mjs'
import {validPlanScope} from '../shared/saba-production-settings.mjs'
test('capacity-only refresh shares the private manager gate and does no target save',async()=>{
 const raw=readFileSync(new URL('../server/api/planning/saba-product-targets.js',import.meta.url),'utf8')
 let reads=0
 const run=new Function('defineEventHandler','requireInternalProduction','getMethod','getQuery','createError','scopedWorkshop','validPlanScope','readProductDailyCapacity',raw.replace(/^import .*$/gm,'').replace('export default','return'))(f=>f,async e=>e.scope,e=>e.method??'GET',e=>e.query,e=>Object.assign(Error('http'),e),scopedWorkshop,validPlanScope,async()=>{reads++;return {records:[]}})
 const query={workshop:'1',month:'1405/10',capacity:'1'},context={cloudflare:{env:{DB:{}}}}
 await assert.rejects(run({query,context,scope:{manager:false,allowed:['1']}}),{statusCode:403});assert.equal(reads,0)
 const r=await run({query,context,scope:{manager:true,allowed:['1','2']}})
 assert.equal(reads,1);assert.deepEqual(r,{month:'1405/10',shop:'1',dailyCapacity:{records:[]}})
})
