import test from 'node:test'
import assert from 'node:assert/strict'
import {manualTargetCatalog,partitionManualTargets,normalizeManualTargets,manualTargetDecision,manualTargetSchedule,observedMonthlyTarget,combineManualProgramTargets} from '../shared/saba-product-targets.mjs'
import {orderTarget,computeOrderPlan} from '../shared/saba-order-plan.mjs'
import {internalProductionScope} from '../shared/saba-internal-access.mjs'
const goods=[{code:'4010001',name:'ست گان',group:'ست',shop:1,basis:'ست',active:true,unit:'عدد',kind:'محصول تولیدی'},{code:'3020005',name:'شلوار جزء ست',shop:1,basis:'عدد',active:true},{code:'1010001',name:'اسپان',shop:null,basis:null,unit:'متر',active:true},{code:'4200001',name:'کیف بیمار',shop:2,basis:'عدد',active:true,kind:'محصول تولیدی'}]
test('manager sees only exact eligible final goods for the selected workshop',()=>{
 const rows=manualTargetCatalog(goods,'1')
 assert.equal(rows.length,1);assert.deepEqual(rows.filter(r=>r.eligible).map(r=>r.code),['4010001'])
 assert.deepEqual(normalizeManualTargets([{code:'4010001',unit:'ست',quantity:'۵۰۰'}],goods,'1405/10','1'),[{code:'4010001',name:'ست گان',unit:'ست',quantity:500}])
 for(const r of [{code:'3020005',unit:'عدد',quantity:1},{code:'1010001',unit:'متر',quantity:1},{code:'4200001',unit:'عدد',quantity:1},{code:'4010001',unit:'عدد',quantity:1},{code:'4010001',unit:'ست',quantity:'1.2'}])assert.throws(()=>normalizeManualTargets([r],goods,'1405/10','1'))
 assert.equal(normalizeManualTargets([{code:'4010001',unit:'ست',quantity:0}],goods,'1405/10','1')[0].quantity,0)
})
test('observed monthly midpoint uses exact prior stage and SKU, absent range remains unknown',()=>{
 const ranges=[{code:'4010001',unit:'ست',stage:'set',days:[{date:'1405/07/01',quantity:100},{date:'1405/08/01',quantity:200}]},{code:'4010001',unit:'عدد',stage:'cut',days:[{date:'1405/08/01',quantity:9000}]}]
 const x=observedMonthlyTarget(goods[0],'1','1405/10','1405/10/04',ranges)
 assert.equal(x.minimum,100);assert.equal(x.maximum,200);assert.equal(x.suggested,150)
 assert.equal(observedMonthlyTarget(goods[3],'2','1405/10','1405/10/04',ranges).suggested,null)
})
test('manual target replaces forecast but never sums with or reduces actual order demand',()=>{
 assert.deepEqual(manualTargetDecision(100,50,500),{manual:100,demand:50,forecast:500,target:100,risk:false,source:'manual'})
 assert.equal(manualTargetDecision(100,200,500).target,200);assert.equal(manualTargetDecision(100,200).risk,true)
 assert.equal(manualTargetDecision(0,null,500).target,0)
 const row={code:'4010001',unit:'ست',name:'ست گان',manualTarget:100,submitted:true,regular:120,special:30,freeFinished:0}
 assert.equal(orderTarget(row).target,150);assert.equal(orderTarget(row).manualRisk,true)
 const plan=computeOrderPlan({from:'1405/10/05',closed:['1405/10/16'],rows:[{...row,submitted:false,regular:null,special:null,manualTarget:100}]},'1405/10/01')
 assert.equal(plan.result[0].byDay.reduce((n,d)=>n+(d.finish??0),0),100)
 const proposed=manualTargetSchedule([{code:'4010001',name:'ست',quantity:100,unit:'ست'}],'1405/10',['1405/10/01','1405/10/16'])
 assert.equal(proposed.rows[0].byDay.reduce((n,d)=>n+d.qty,0),100);assert.ok(!proposed.days.includes('1405/10/16'))
})
test('only legacy admin or active planning manager can manage targets',()=>{
 const active={status:'active',user:{id:5}}
 assert.equal(internalProductionScope(active,'planning_manager','office').manager,true)
 assert.equal(internalProductionScope(active,'workshop_lead','workshop1').manager,false)
 assert.equal(internalProductionScope({status:'pending',user:{id:5}},'planning_manager','office').manager,false)
 assert.equal(internalProductionScope({admin:true},null,null).manager,true)
})

test('storefront and confirmed orders remain distinct from manual target',()=>{
 const manual=[{code:'4010001',name:'ست',unit:'ست',quantity:100},{code:'3050001',name:'روبالشی',unit:'عدد',quantity:5}]
 const confirmed=[{code:'4010001',name:'ست',unit:'ست',quantity:120}]
 const rows=combineManualProgramTargets(manual,confirmed,{known:true,unmatched:0,combined:[{code:'4010001',name:'ست',unit:'ست',confirmed:120,storefront:80}]})
 const a=rows.find(r=>r.code==='4010001');assert.equal(a.quantity,200);assert.equal(a.manual,100);assert.equal(a.risk,true);assert.equal(a.capacityVerified,false)
 assert.equal(rows.find(r=>r.code==='3050001').quantity,5)
 assert.equal(combineManualProgramTargets(manual,confirmed,{known:false})[0].demandComplete,false)
})

import {DatabaseSync} from 'node:sqlite'
import {readManualProductionTargets,saveManualProductionTargets} from '../server/utils/saba-product-targets.js'
test('real SQLite schema persistence, revision conflict and workshop isolation',async()=>{
 const raw=new DatabaseSync(':memory:')
 const db={prepare(sql){const stmt=raw.prepare(sql);function bind(...args){return {first:async()=>stmt.get(...args)??null,run:async()=>({meta:{changes:Number(stmt.run(...args).changes)}})}}return {...bind(),bind}}}
 assert.equal((await readManualProductionTargets(db,'1','1405/10')).revision,0)
 const rows=[{code:'4010001',name:'ست',unit:'ست',quantity:100}]
 assert.equal((await saveManualProductionTargets(db,'1','1405/10',0,rows)).revision,1)
 assert.equal(await saveManualProductionTargets(db,'1','1405/10',0,[]),null)
 assert.deepEqual((await readManualProductionTargets(db,'1','1405/10')).rows,rows)
 assert.deepEqual((await readManualProductionTargets(db,'2','1405/10')).rows,[])
 assert.equal((await saveManualProductionTargets(db,'1','1405/10',1,[])).revision,2)
 assert.deepEqual((await readManualProductionTargets(db,'1','1405/10')).rows,[]);raw.close()
})

import {previewTargetImport} from '../shared/saba-target-import.mjs'
test('raw materials, inactive and incorrectly classified items never appear or enter targets',()=>{
 const raw={code:'1010001',name:'اسپان',shop:1,basis:'عدد',active:true,kind:'محصول تولیدی'}
 const nylon={...raw,code:'1050002',name:'نایلون'},elastic={...raw,code:'1030001',name:'کش'}
 const inactive={...goods[0],code:'4010002',active:false},ambiguous={...goods[0],code:'4010003',kind:'نیازمند بررسی'}
 const catalog=[...goods.filter(g=>g.code!==raw.code),raw,nylon,elastic,inactive,ambiguous]
 const list=manualTargetCatalog(catalog,'1');assert.deepEqual(list.map(g=>g.code),['4010001'])
 for(const row of [raw,nylon,elastic,inactive,ambiguous]){
  const request={code:row.code,unit:row.basis,quantity:10};assert.throws(()=>normalizeManualTargets([request],catalog,'1405/10','1'))
  assert.equal(previewTargetImport([['کد کالا','نام محصول','تعداد هدف'],[row.code,row.name,10]],list).errors.length,1)
 }
 const stored=[{code:'4010001',unit:'ست',quantity:1},{code:'1010001',unit:'عدد',quantity:2}]
 assert.deepEqual(partitionManualTargets(stored,catalog,'1'),{valid:[stored[0]],held:[stored[1]]})
 assert.deepEqual(manualTargetCatalog(catalog,'2').map(g=>g.code),['4200001'])
})

import {readFileSync} from 'node:fs'
test('dashboard summary reads only eligible stored production targets',()=>{
 const source=readFileSync(new URL('../server/api/planning/saba-dashboard-summary.get.js',import.meta.url),'utf8')
 assert.match(source,/const manual=await readEligibleManualProductionTargets\(db,shop,month\)/)
 assert.doesNotMatch(source,/\breadManualProductionTargets\b/)
})
