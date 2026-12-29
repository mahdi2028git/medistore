import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,compileTemplate} from 'vue/compiler-sfc'
import {setCapacityEvidence,setOrderEstimate,setGoalPeriods,isStandardSetScope} from '../shared/saba-set-capacity-report.mjs'
test('working-date final receipts, lower/upper halves, latest snapshot and month-to-date',()=>{
 const rows=[['1405/07/19',100],['1405/07/26',200],['1405/07/27',300],['1405/07/28',400],['1405/08/04',500],['1405/10/01',9999],['1405/10/06',9000]].map(([date,quantity])=>({date,quantity,sourceAsOf:'1405/10/05'}))
 const e=setCapacityEvidence(rows,'1405/10/05','1405/10')
 assert.equal(e.days,6);assert.equal(e.lower,200);assert.equal(e.mean,1916.5);assert.equal(e.upper,3633);assert.equal(e.excluded,0);assert.equal(e.sourceAsOf,'1405/10/05')
})
test('conservative order hours and nominal stage comparison are not delivery promise',()=>{
 const e=setOrderEstimate(200,{lower:655.5555556,mean:1163.1579},480,null)
 assert.ok(Math.abs(e.lower.hours-2.44068)<0.001);assert.ok(Math.abs(e.mean.hours-1.37557)<0.001);assert.equal(e.nominal.nominalPerHour,80);assert.equal(e.nominalExample,true)
 assert.equal(setOrderEstimate(200,{lower:655,mean:1163},null,null).lower,null)
 assert.equal(setOrderEstimate(0,{lower:655},480,null),null)
})
test('periods count workdays; baseline never reduced, null real output stays unknown',()=>{
 const goal=setGoalPeriods({month:'1405/10',today:'1405/10/05',base:190,special:[{code:'4010001',unit:'ست',date:'1405/10/05',quantity:40,covered:30},{code:'4010001',unit:'ست',date:'1405/10/05',quantity:20,covered:null}],evidence:{lower:655.555,recorded:[]},confirmed:30,storefront:20})
 assert.equal(goal.periods.at(-1).workdays,20);assert.equal(goal.periods.slice(0,3).reduce((n,r)=>n+r.workdays,0),20);assert.equal(goal.periods.at(-1).base,190);assert.equal(goal.periods.at(-1).specialNet,10);assert.equal(goal.periods.at(-1).specialUnknown,20);assert.equal(goal.monthlyProposed,200);assert.equal(goal.periods.at(-1).actual,null)
 const unknown=setGoalPeriods({month:'1405/10',today:'1405/10/05',evidence:{lower:655.555,recorded:[]}})
 assert.equal(unknown.periods.at(-1).base,null);assert.equal(unknown.monthlyProposed,null);assert.equal(unknown.periods.at(-1).dedicatedLowerCapacity,13111)
})
test('private report route and presentation compile',()=>{
 const source=readFileSync(new URL('../pages/saba-set-capacity-report.vue',import.meta.url),'utf8'),{descriptor,errors}=parse(source);assert.deepEqual(errors,[]);assert.deepEqual(compileTemplate({source:descriptor.template.content,filename:'report.vue',id:'capacity'}).errors,[])
 assert.match(readFileSync(new URL('../server/api/planning/saba-set-capacity-report.get.js',import.meta.url),'utf8'),/await requireSabaPlanningManager/)
 assert.match(readFileSync(new URL('../server/middleware/saba-survey.js',import.meta.url),'utf8'),/dashboard\/saba-set-capacity-report/)
})

import {capacityCatalog,readCapacityProduct} from '../server/utils/saba-capacity-catalog.js'
import {genericProductionSearchScope} from '../server/utils/workshop-semantic-search.mjs'
import {rankProducts} from '../shared/product-name-search.mjs'
test('capacity report scope validates exact eligible model, shop and unit; raw inputs excluded and production components remain separate',async()=>{
 const goods=[{code:'4010001',name:'ست گان بیمار',shop:1,kind:'محصول تولیدی',basis:'ست',active:true},{code:'4200001',name:'کیف بیمار',shop:2,kind:'محصول تولیدی',basis:'عدد',active:true},{code:'1010001',name:'اسپان',shop:1,kind:'مواد و ملزومات',basis:'عدد',active:true},{code:'3020005',name:'شلوار جزء ست',shop:1,kind:'محصول تولیدی',basis:'عدد',active:true}]
 const list=capacityCatalog(goods,['1','2']);assert.deepEqual(list.map(g=>[g.code,g.shop,g.unit]),[['4010001','1','ست'],['3020005','1','عدد'],['4200001','2','عدد']]);assert.equal(list.find(x=>x.code==='3020005').stage,'intermediate');assert.equal(list.find(x=>x.code==='4200001').stage,'finished')
 assert.equal(rankProducts(list,'۴۲۰۰۰۰۱')[0].code,'4200001')
 const master={code:'4200001',name:'کیف بیمار استاندارد',group_name:'کیف بیمار',unit:'عدد',active:1,saleable:1},db={prepare:sql=>({bind:code=>({first:async()=>code===master.code?master:null})})}
 assert.equal((await readCapacityProduct(db,{code:'4200001',workshop:'2',unit:'عدد'},['1','2'])).code,'4200001')
 assert.equal(await readCapacityProduct(db,{code:'4200001',workshop:'1',unit:'عدد'},['1','2']),null)
 assert.equal(await readCapacityProduct(db,{code:'4200001',workshop:'2',unit:'ست'},['1','2']),null)
 assert.equal(await readCapacityProduct(db,{code:'1010001'},['1','2']),null)
})
test('other SKU and workshop use only its own receipts, own unit and own stored scenario',()=>{
 const scope={shop:'2',code:'4200001',unit:'عدد'};assert.equal(isStandardSetScope(scope),false)
 const e=setCapacityEvidence([{date:'1405/07/19',quantity:100,sourceAsOf:'1405/09/29'},{date:'1405/07/26',quantity:200,sourceAsOf:'1405/09/29'}],'1405/10/05','1405/10')
 const unknown=setOrderEstimate(100,e,null,null,scope);assert.equal(unknown.nominal,null);assert.equal(unknown.lower,null);assert.equal(unknown.nominalExample,false);assert.equal(e.mean,150)
 const known=setOrderEstimate(100,e,480,null,scope);assert.equal(known.lower.hours,8);assert.equal(known.nominal,null)
 const empty=setOrderEstimate(100,setCapacityEvidence([],'1405/10/05','1405/10'),480,null,scope);assert.equal(empty.mean,null);assert.equal(empty.nominal,null)
 const scenario={readyCut:true,efficiency:80,stages:[{stage:'elastic',seconds:50,resources:1},{stage:'sewing',seconds:50,resources:1},{stage:'packing',seconds:50,resources:1}]}
 assert.equal(setOrderEstimate(100,e,480,scenario,scope).nominal.nominalPerHour,72)
})
test('generic-only semantic scope never transmits unknown private names, exact codes or dimensions',()=>{
 const rows=[{code:'3010001',name:'گان بیمار ساده'},{code:'3010002',name:'گان بیمار پارچه ای'}]
 const parsed=genericProductionSearchScope(rows,'گان بیمار');assert.ok(parsed);assert.equal(parsed.mode,'rerank');assert.equal(parsed.candidates.length,2)
 assert.equal(genericProductionSearchScope([...rows,{code:'3010003',name:'گان بیمار بیمارستان خصوصی'}],'گان بیمار'),null)
 assert.equal(genericProductionSearchScope(rows,'3010001'),null);assert.equal(genericProductionSearchScope(rows,'گان بیمار 120'),null)
})
