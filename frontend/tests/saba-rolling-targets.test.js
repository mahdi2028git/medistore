import test from 'node:test'
import assert from 'node:assert/strict'
import {rollingProgress,nextRecurringForecast,proposedCutBuffer,reconciledRollingEvents} from '../shared/saba-rolling-targets.mjs'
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
