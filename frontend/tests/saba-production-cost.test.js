import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {grossBom,costScenario,scenarioQuantity,estimateScenarioTime} from '../shared/saba-production-cost.mjs'
import {receiptDaySummary} from '../shared/saba-hourly-capacity.mjs'
const product={code:'3010002',shop:'1',unit:'عدد',pack:150}
const goods=[['3010002','گان بیمار','عدد'],['2040002','برش گان','عدد'],['1050002','نایلون35*25','عدد'],['1050005','نایلون120*80','عدد'],['1010001','اسپان','متر']]
const material=(code,quantity)=>({code,quantity:String(quantity),unit:goods.find(g=>g[0]===code)[2]})
const bom={schema:1,sourceDate:'1405/10/02',sourceFile:'فرمولها(1).xls',catalog:goods.map(([code,name,unit])=>({code,name,unit,active:true})),variants:[
 {key:'3010002|239|51002|1',productCode:'3010002',formulaCode:'51002',version:'1',outputUnit:'عدد',outputQuantity:'150',scope:'whole-product',materials:[material('2040002',150),material('1050002',150),material('1050005',1)]},
 {key:'2040002|212|11002|3',productCode:'2040002',formulaCode:'11002',version:'3',outputUnit:'عدد',outputQuantity:'1',scope:'cut-station',workshop:'1',materials:[material('1010001',1.47)]}
]}
test('2000 verified 150-piece packs of exact individual gown produce 300000 pieces and exact gross fabric/material needs, not a cart order',()=>{
 const n=scenarioQuantity('۲۰۰۰','pack',150)
 assert.equal(n,300000)
 assert.equal(scenarioQuantity(2000,'pack',null),null)
 assert.equal(scenarioQuantity(1000000,'pack',150),null)
 assert.equal(scenarioQuantity('0','unit',null),null)
 const b=grossBom(bom,product,n)
 assert.equal(b.ready,true)
 assert.equal(b.intermediates[0].quantity,300000)
 assert.deepEqual(Object.fromEntries(b.materials.map(m=>[m.code,m.quantity])),{'1010001':441000,'1050002':300000,'1050005':2000})
 assert.deepEqual(b.formulas,['51002 نسخه 1','11002 نسخه 3'])
 const c=costScenario(b.materials,{'1010001':366390,'1050002':19994.6681,'1050005':276276.275723},n,150,'')
 assert.equal(Math.round(c.materialTotal/10),16812894298)
 assert.equal(Math.round(c.costPerUnit/10),56043)
 assert.equal(Math.round(c.costPerPack/10),8406447)
 assert.equal(c.total,null)
 assert.equal(Math.round(costScenario(b.materials,{'1010001':366390,'1050002':19994.6681,'1050005':276276.275723},n,150,'0').total/10),16812894298)
 assert.equal(costScenario(b.materials,{'1010001':366390,'1050002':19994.6681},n,150,'0').materialTotal,null)
})
test('unambiguous formula required, do not claim total if nested cut unknown, inventory not subtracted, pieces rounded only once',()=>{
 const b=grossBom(bom,product,151)
 assert.equal(b.materials.find(m=>m.code==='1050005').quantity,2)
 assert.equal(grossBom({...bom,variants:[...bom.variants,bom.variants[1]]},product,300000).ready,false)
 assert.equal(grossBom({...bom,variants:bom.variants.slice(0,1)},product,300000).ready,false)
 assert.equal(grossBom(bom,{...product,shop:'2'},300000).ready,false)
 assert.equal(grossBom(bom,product,1000001).ready,false)
})
test('actual engine excludes Thursday receipt; illustrative eight hours not measured capacity or delivery date',()=>{
 const raw=[['1405/07/08',2250],['1405/07/09',450],['1405/07/28',450],['1405/08/17',2250],['1405/08/19',2400]].map(([date,quantity])=>({date,quantity}))
 const summary=receiptDaySummary(raw,'1405/10')
 assert.equal(summary.days,4);assert.equal(summary.quantity,7350);assert.equal(summary.mean,1837.5)
 assert.deepEqual(summary.rows.map(r=>r.date),['1405/07/08','1405/07/28','1405/08/17','1405/08/19'])
 const time=estimateScenarioTime(300000,{summary,matched:{rate:null,mismatched:0}},8)
 assert.equal(time.workdays,164);assert.equal(time.lowerWorkdays,223);assert.equal(time.bestWorkdays,125);assert.equal(time.rate,229.6875);assert.equal(Math.round(time.hours*100)/100,1306.12);assert.equal(time.measured,false);assert.equal(time.isDeliveryPromise,false)
 assert.equal(estimateScenarioTime(300000,{summary,matched:{rate:null}},'').hours,null)
 assert.equal(estimateScenarioTime(300000,{summary,matched:{rate:200,mismatched:0}},8).hours,1500)
})
test('private manager page compiles with protected read-only endpoint and no cost data in public client source',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 const page=read('../pages/saba-production-cost.vue')
 const {descriptor,errors}=parse(page);assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'cost.vue',id:'cost'}).errors,[])
 assert.doesNotMatch(page,/366390|634413\.108/)
 const endpoint=read('../server/api/admin/saba-production-cost.get.js')
 assert.match(endpoint,/await requireInternalProduction\(event\)/);assert.match(endpoint,/!scope\.manager/);assert.match(endpoint,/private, no-store/)
 assert.doesNotMatch(endpoint,/\.run\(|INSERT INTO|UPDATE [a-z_]+ SET|DELETE FROM/)
 assert.match(read('../server/middleware/saba-survey.js'),/dashboard\/saba-production-cost/)
 assert.match(read('../pages/saba-customer-production-orders.vue'),/dashboard\/saba-production-cost/)
})
