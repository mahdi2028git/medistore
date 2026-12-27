import test from 'node:test'
import assert from 'node:assert/strict'
import {drapeGroupEvidence,drapePrioritySchedule,advisoryTargetSchedule} from '../shared/saba-drape-priority.mjs'
import {manualTargetSchedule} from '../shared/saba-product-targets.mjs'
test('observed group daily average uses actual same-day total rather than sum of SKU means',()=>{
 const ranges=[{code:'3040001',unit:'عدد',stage:'intermediate',days:[{date:'1405/09/01',quantity:2000},{date:'1405/09/02',quantity:1000}]},{code:'3040002',unit:'عدد',stage:'intermediate',days:[{date:'1405/09/01',quantity:1000},{date:'1405/09/03',quantity:3000}]},{code:'4010001',unit:'ست',stage:'set',days:[{date:'1405/09/01',quantity:999}]}]
 const x=drapeGroupEvidence(ranges,'1405/10','1405/10/06')
 assert.equal(x.days,3);assert.equal(x.total,7000);assert.equal(x.daily,2333);assert.equal(x.month,'1405/09')
})
test('drape batch fills first available days to observed ceiling, exact remaining and spill, no other SKU',()=>{
 const rows=[{code:'3040001',name:'drape A',unit:'عدد',quantity:20000},{code:'3040002',name:'drape B',unit:'عدد',quantity:6980,held:true},{code:'4010001',name:'set',unit:'ست',quantity:2000}]
 const s=manualTargetSchedule(rows,'1405/10',[]),args={rows:s.rows,days:s.days,today:'1405/10/06',month:'1405/10',shop:'1',evidence:{daily:2760,days:7,month:'1405/09'},progressEvents:[{code:'3040001',unit:'عدد',date:'1405/10/01',quantity:3200}]}
 const p=drapePrioritySchedule(args);assert.equal(p.remaining,23780);assert.equal(p.firstDecade,11040);assert.equal(p.spill,12740);assert.equal(p.unallocated,0);assert.equal(p.models.length,2);assert.ok(p.daily.every(d=>d.qty<=2760));assert.equal(p.daily.reduce((n,d)=>n+d.qty,0),p.remaining)
 assert.equal(drapePrioritySchedule({...args,shop:'2'}),null)
 const manual=drapePrioritySchedule({...args,assignedRows:[{code:'3040002',unit:'عدد',date:'1405/10/06',quantity:500}]});assert.equal(manual.models.find(x=>x.code==='3040002').planned.find(x=>x.date==='1405/10/06').qty,500);assert.equal(manual.daily.find(x=>x.date==='1405/10/06').qty,2760);assert.equal(manual.daily.reduce((n,d)=>n+d.qty,0),manual.remaining)
})

test('board default proposal and parallel rows use shared exact manual assignment reserve, no double count',()=>{
 const rows=[{code:'3010002',name:'گان',unit:'عدد',quantity:100,actual:10},{code:'4010001',name:'ست',unit:'ست',quantity:50,actual:null}],days=manualTargetSchedule(rows,'1405/10',[]).days,today='1405/10/06'
 const p=advisoryTargetSchedule({rows,days,today,month:'1405/10',shop:'1',assignedRows:[{code:'3010002',unit:'عدد',date:today,quantity:30}]})
 const a=p.rows.find(r=>r.code==='3010002');assert.equal(a.byDay.find(d=>d.date===today).qty,30);assert.equal(a.byDay.find(d=>d.date===today).assigned,true);assert.equal(a.byDay.reduce((n,d)=>n+d.qty,0),90)
 const b=p.rows.find(r=>r.code==='4010001');assert.equal(b.byDay.reduce((n,d)=>n+d.qty,0),50);assert.ok(b.byDay.every(d=>!d.assigned))
 const over=advisoryTargetSchedule({rows,days,today,month:'1405/10',shop:'1',assignedRows:[{code:'3010002',unit:'عدد',date:today,quantity:95}]});assert.equal(over.conflict,true);assert.equal(over.rows[0].byDay.filter(d=>!d.assigned).reduce((n,d)=>n+d.qty,0),0)
})
import {readFileSync} from 'node:fs'
test('board uses shared advisory on default calendar without creating saved assignments; scoped and export consume same helper',()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
 for(const p of ['../components/SabaTargetCalendarBoard.vue','../components/SabaScopedProductTargets.vue','../shared/saba-manual-baseline-export.mjs'])assert.match(read(p),/advisoryTargetSchedule/)
 const board=read('../components/SabaTargetCalendarBoard.vue');assert.match(board,/!x.assigned/);assert.match(board,/پیشنهادهای ذخیره‌نشده/);assert.match(board,/drape-bar/)
 const api=read('../server/utils/saba-target-calendar.js');assert.match(api,/receivedWorkshopReports/);assert.match(api,/reconciledRollingEvents/);assert.match(api,/unified.invalid\|\|unified.truncated/)
})
