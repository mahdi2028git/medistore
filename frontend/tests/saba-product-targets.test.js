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

import {targetPeriods,heldTargetRows,productCapacityEvidence} from '../shared/saba-product-targets.mjs'
import {plannerCatalog} from '../server/saba/planner-catalog.mjs'
import {isSetComponent} from '../shared/saba-production-settings.mjs'
test('approved independent cap and sleeve trousers; verified exact roll; component status unchanged',()=>{
 const raw=[{code:'3020005',name:'شلوار اسلیو آبی نفتی 38 گرم',group_name:'شلوارها',active:1,saleable:1,unit:'عدد'},{code:'3030003',name:'کلاه بیمار آبی نفتی 25 گرم',group_name:'کلاه ها',active:1,saleable:1,unit:'عدد'},{code:'3100002',name:'رول ملحفه  16 گرم عرض 80 طول 20',group_name:'رول ملحفه',active:1,saleable:1,unit:'عدد'},{code:'3020006',name:'شلوار بیمار',group_name:'شلوارها',active:1,saleable:1,unit:'عدد'}]
 const approved=[{id:2078074,name:'شلوار بیمار اسلیو',registration_status:'approved'},{id:2078084,name:'کلاه بیمار',registration_status:'approved'}]
 const catalog=plannerCatalog(raw,[],approved)
 assert.deepEqual(manualTargetCatalog(catalog,'1').map(r=>r.code),['3020005','3030003','3020006']);assert.deepEqual(manualTargetCatalog(catalog,'2').map(r=>r.code),['3100002']);assert.ok(isSetComponent('1','3020005'))
 assert.equal(manualTargetCatalog(plannerCatalog(raw,[],[]),'1').length,3)
 assert.equal(manualTargetCatalog(plannerCatalog(raw.map(r=>({...r,saleable:0})),[],approved),'2').length,0)
})
test('monthly, decade and calendar-week allocations are consistent; unknown dates not invented',()=>{
 const s=manualTargetSchedule([{code:'4010001',quantity:100,unit:'ست'}],'1405/10',['1405/10/16'])
 const p=targetPeriods(s.rows[0],'1405/10','1405/10/05',s.known)
 assert.equal(p.monthly,100);assert.equal(p.decades.reduce((a,b)=>a+b),100);assert.ok(p.week>=p.day);assert.equal(targetPeriods(s.rows[0],'1405/10','1405/10/16',true).day,0);assert.equal(targetPeriods(s.rows[0],'1405/10','1405/11/01',true).day,null);assert.equal(targetPeriods(s.rows[0],'1405/10','1405/10/05',false).week,null)
 assert.deepEqual(heldTargetRows([{code:'4100014',name:'x',unit:'عدد',quantity:3,secret:'not exposed'}]).map(r=>[r.code,r.quantity,r.secret]),[['4100014',3,undefined]])
})
test('capacity evidence prefers exact history and does not mix dissimilar SKU or units',()=>{
 const ranges=[{code:'4100008',unit:'عدد',stage:'finished',days:[{date:'1405/09/01',quantity:60}]},{code:'4110008',unit:'عدد',stage:'finished',days:[{date:'1405/09/02',quantity:120}]},{code:'4110002',unit:'عدد',stage:'finished',days:[{date:'1405/09/02',quantity:500}]},{code:'4100007',unit:'ست',stage:'set',days:[{date:'1405/09/02',quantity:999}]}]
 const g={code:'4100007',basis:'عدد'};const p=productCapacityEvidence(g,'2','1405/10','1405/10/05',ranges)
 assert.equal(p.kind,'similar');assert.equal(p.daily,60);assert.deepEqual(p.peer.sourceCodes,['4100008','4110008']);assert.equal(productCapacityEvidence(g,'1','1405/10','1405/10/05',ranges).daily,null)
 ranges.push({code:g.code,unit:'عدد',stage:'finished',days:[{date:'1405/09/03',quantity:40},{date:'1405/09/04',quantity:80}]});assert.equal(productCapacityEvidence(g,'2','1405/10','1405/10/05',ranges).daily,40)
 assert.equal(productCapacityEvidence({code:'3100002',basis:'عدد'},'2','1405/10','1405/10/05',ranges).kind,'unknown')
})

test('all verified models of selected workshop can receive a separate stage target',()=>{const complete=[...goods,{code:'3020010',name:'شلوار جزء ست',shop:1,basis:'عدد',active:true,kind:'محصول تولیدی'}];const list=manualTargetCatalog(complete,'1');assert.ok(list.some(g=>g.code==='3020010'&&g.component));assert.equal(normalizeManualTargets([{code:'3020010',unit:'عدد',quantity:123}],complete,'1405/10','1')[0].quantity,123);assert.ok(!list.some(g=>g.code==='1010001'||g.code==='4200001'))})

test('new Kardex models with verified production orders enter their exact workshops',()=>{const catalog=plannerCatalog([{code:'4200007',name:'کیف چرمی هدیه افتتاحیه (فیروزه ای)',group_name:'کیف بیمار',active:1,saleable:1,unit:'عدد'},{code:'4300001',name:'کاور کفش نایلونی (آبی)',group_name:'کاورهای نایلونی',active:1,saleable:1,unit:'عدد'}],[],[]);assert.deepEqual(manualTargetCatalog(catalog,'1').map(r=>r.code),['4300001']);assert.deepEqual(manualTargetCatalog(catalog,'2').map(r=>r.code),['4200007'])})

test('shared target label normalization preserves exact former matching rules',async()=>{
 const {normalizeTargetLabel,digits}=await import('../shared/saba-survey.mjs')
 const previous=v=>digits(v??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim().toLowerCase()
 for(const value of [null,undefined,0,1234,'  كالا\u200cى   ۱۲۳ ','ＡＢＣ','  لباس\tمردانه  ','۲۵٠','SET','گان ۳۸','ملحفه‌کشدار'])assert.equal(normalizeTargetLabel(value),previous(value))
})
