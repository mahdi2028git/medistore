import test from 'node:test'
import assert from 'node:assert/strict'
import {rollingProgress,nextRecurringForecast,proposedCutBuffer,reconciledRollingEvents,outsideRecurringForecasts} from '../shared/saba-rolling-targets.mjs'
import {manualTargetSchedule} from '../shared/saba-product-targets.mjs'
test('remaining based on known actual, missing report not zero; exact integer catchup',()=>{
 const s=manualTargetSchedule([{code:'4010001',unit:'ست',quantity:10000}],'1405/10',[]),r=s.rows[0]
 const p=rollingProgress(r,s.days,'1405/10/06',[{code:r.code,unit:r.unit,date:'1405/10/01',quantity:3200}])
 assert.equal(p.actual,3200);assert.equal(p.daysRemaining,18);assert.equal(p.remaining,6800);assert.ok(p.missingDays.includes('1405/10/05'));assert.equal(p.partial,true);assert.equal(p.catchup.reduce((n,d)=>n+d.qty,0),6800);assert.ok(p.catchup.every(d=>d.date>='1405/10/06'))
 assert.equal(rollingProgress(r,s.days,'1405/10/06',[]).remaining,r.quantity);assert.equal(rollingProgress(r,s.days,'1405/10/06',[]).actual,null);assert.ok(p.catchup.some(d=>d.date==='1405/10/06'))
 assert.equal(rollingProgress(r,null,'1405/10/05',[]).daysRemaining,null)
})
test('next month forecast from previous complete order months only, same code/unit/shop',()=>{
 const r={code:'4010001',unit:'ست',manual:5000},h=[{workshop:'1',product_code:r.code,unit:r.unit,month:'1405/09',ordered_quantity:100,source_as_of:'1405/10/01'},{workshop:'1',product_code:r.code,unit:r.unit,month:'1405/08',ordered_quantity:200,source_as_of:'1405/10/01'},{workshop:'1',product_code:r.code,unit:r.unit,month:'1405/10',ordered_quantity:1,source_as_of:'1405/10/01'}]
 assert.equal(nextRecurringForecast(r,'1','1405/10','1405/10/05',h).quantity,150)
 assert.equal(nextRecurringForecast(r,'2','1405/10','1405/10/05',h).source,'recurring-scenario')
})
test('cut buffer only exact shared direct cut coefficients; unknown stock not zero',()=>{
 const row={code:'4010001',unit:'ست'},forecast={month:'1405/11',quantity:190}
 const variant={productCode:row.code,scope:'whole-product',outputQuantity:'10',materials:[{code:'2040001',name:'برش گان',unit:'عدد',quantity:'10'},{code:'2050001',name:'برش شلوار',unit:'عدد',quantity:'20'}]}
 const b=proposedCutBuffer(row,forecast,{variants:[variant],sourceDate:'1405/10/02'})
 assert.equal(b.status,'proposed');assert.equal(b.stockKnown,false);assert.equal(b.components[1].quantity,b.components[0].quantity*2)
 assert.equal(proposedCutBuffer(row,forecast,{variants:[variant,{...variant,materials:[{...variant.materials[0],quantity:'20'}]}]}).status,'unknown')
 assert.equal(proposedCutBuffer(row,forecast,{variants:[]}).status,'unknown')
})

test('rolling uses off-plan final receipts once, excludes pending and ambiguous sources',()=>{
 const base={workshop:'1',date:'1405/10/01',code:'4010001',unit:'ست',stage:'finished',quantity:3200};const pending={...base,id:'p',date:'1405/10/05',source:'inbox',status:'pending'};const a={...base,id:'h',source:'history',status:'recorded'};const b={...base,id:'w',source:'website',status:'approved'};const x={...base,id:'x',date:'1405/10/05',source:'website',status:'approved'},y={...x,id:'y',source:'google'};
 const result=reconciledRollingEvents([a,a,b,pending,x,y],'1','1405/10','1405/10/06');assert.equal(result.events.length,1);assert.equal(result.events[0].quantity,3200);assert.equal(result.partial,true)
})

test('recurring products outside monthly baseline require two distinct valid prior months',()=>{
 const goods=[{code:'4010001',name:'ست',basis:'ست',shop:1,eligible:true},{code:'3010002',name:'گان',basis:'عدد',shop:1,eligible:true},{code:'4010005',name:'ست',basis:'ست',shop:1,eligible:true},{code:'4100001',name:'لباس',basis:'عدد',shop:2,eligible:true},{code:'3040021',name:'نامعتبر',basis:'عدد',shop:1,eligible:false}]
 const h=goods.flatMap(g=>['1405/08','1405/09'].map(month=>({workshop:g.shop,product_code:g.code,unit:g.basis,month,ordered_quantity:100,source_as_of:'1405/09/29'})))
 h.splice(h.findIndex(x=>x.product_code==='4010005'),1)
 const x=outsideRecurringForecasts(goods,[{code:'3010002',unit:'عدد'}],'1','1405/10','1405/10/06',h)
 assert.deepEqual(x.map(r=>r.code),['4010001']);assert.equal(x[0].quantity,100);assert.equal(x[0].months.length,2)
})

import {heldProgramCapacityEvidence,heldProgramCapacityCodes,targetPeriods} from '../shared/saba-product-targets.mjs'
test('held user-approved plan has integer period shares and safe peers only, no standalone cap capacity',()=>{
 const row={code:'3040021',unit:'عدد',quantity:100},s=manualTargetSchedule([row],'1405/10',[]),p=targetPeriods(s.rows[0],'1405/10','1405/10/06',true);assert.equal(p.decades.reduce((a,b)=>a+b),100)
 const ranges=[{code:'3040005',unit:'عدد',stage:'intermediate',days:[{date:'1405/08/01',quantity:100},{date:'1405/08/02',quantity:200}]},{code:'3040006',unit:'عدد',stage:'intermediate',days:[{date:'1405/09/01',quantity:40},{date:'1405/09/02',quantity:80}]},{code:'4010006',unit:'ست',stage:'set',days:[{date:'1405/09/01',quantity:500},{date:'1405/09/02',quantity:600}]},{code:'4100008',unit:'عدد',stage:'finished',days:[{date:'1405/09/01',quantity:60}]}]
 assert.equal(heldProgramCapacityEvidence(row,'1','1405/10','1405/10/06',ranges).daily,40);assert.deepEqual(heldProgramCapacityCodes(row,'2'),[])
 const cap=heldProgramCapacityEvidence({code:'3030004',unit:'عدد'},'1','1405/10','1405/10/06',ranges);assert.equal(cap.componentEquivalent,500);assert.equal(cap.daily,null);assert.equal(cap.kind,'component-equivalent');assert.equal(heldProgramCapacityEvidence({code:'4100014',unit:'عدد'},'2','1405/10','1405/10/06',ranges).daily,60)
})

test('held off-plan single peer evidence remains explicitly limited and full plan totals include held',()=>{
 const row={code:'4100014',unit:'عدد',quantity:200},recorded=[{code:'4100008',unit:'عدد',stage:'finished',days:[{date:'1405/09/06',quantity:60}]}];const x=heldProgramCapacityEvidence(row,'2','1405/10','1405/10/06',[],recorded);assert.equal(x.daily,60);assert.match(x.source,/غیرکاری/)
 const s=manualTargetSchedule([row,{code:'4110001',unit:'عدد',quantity:400}],'1405/10',[]);assert.equal(s.rows.map(r=>targetPeriods(r,'1405/10','1405/10/06',true).monthly).reduce((a,b)=>a+b),600);const p=rollingProgress(s.rows[0],s.days,'1405/10/06',[],true);assert.equal(p.actual,null);assert.equal(p.remaining,200);assert.equal(p.catchup.reduce((a,b)=>a+b.qty,0),200)
 const g={code:'4010001',name:'ست',basis:'ست',shop:1,eligible:true},h=['1405/08','1405/09','1405/10'].map(month=>({workshop:1,product_code:g.code,unit:g.basis,month,ordered_quantity:100,source_as_of:'1405/09/29'}));const r=outsideRecurringForecasts([g],[],'1','1405/11','1405/10/06',h);assert.equal(r.length,1);assert.deepEqual(r[0].months,['1405/08','1405/09'])
})
