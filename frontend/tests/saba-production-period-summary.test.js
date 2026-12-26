import test from 'node:test'
import assert from 'node:assert/strict'
import {periodBounds,stagePeriodMetrics,finalReceiptMap,googleApprovedMap,eventKey,intermediatePeriodMetrics,periodProductProgress,actualOnlyStageMetrics,actualOnlyStageProducts,finalProductionEvents,finalProductionEventMap} from '../shared/saba-production-period-summary.mjs'
const dates=Array.from({length:30},(_,i)=>'1405/10/'+String(i+1).padStart(2,'0'))
const row={code:'4010001',unit:'ست',byDay:[{date:'1405/10/05',cut:5,finish:4,actualCut:3,actualFinish:2},{date:'1405/10/06',cut:5,finish:4,actualCut:0,actualFinish:null},{date:'1405/10/07',cut:5,finish:4,actualCut:null,actualFinish:null},{date:'1405/10/11',cut:5,finish:4,actualCut:null,actualFinish:null}]}
test('month uses today independently of clicked date, selected decade uses end of block',()=>{
 const b=periodBounds(dates,'1405/10/18','1405/10/06')
 assert.equal(b.monthAsOf,'1405/10/06');assert.equal(b.decade,2);assert.equal(b.decadeTo,'1405/10/20');assert.equal(b.decadeAsOf,null)
 const m=stagePeriodMetrics([row],b.first,b.last,b.monthAsOf,'cut')[0]
 assert.equal(m.target.total,20);assert.equal(m.targetElapsed.total,10);assert.equal(m.actual.total,3);assert.equal(m.variance,-7)
 const future=stagePeriodMetrics([row],b.decadeFrom,b.decadeTo,b.decadeAsOf,'cut')[0]
 assert.equal(future.target.total,5);assert.equal(future.actual.total,null);assert.equal(future.remaining,null)
 assert.equal(periodBounds(dates,'1405/10/01','1405/11/01').monthAsOf,'1405/10/30')
 assert.equal(periodBounds(dates,'1405/10/01','1405/09/29').monthAsOf,null)
})
test('elapsed missing report stays unknown; full decade goal is separate from target so far',()=>{
 const m=stagePeriodMetrics([row],'1405/10/01','1405/10/10','1405/10/06','cut')[0]
 assert.equal(m.target.total,15);assert.equal(m.targetElapsed.total,10);assert.equal(m.actual.total,3);assert.equal(m.remaining,12)
 const missing=stagePeriodMetrics([row],'1405/10/01','1405/10/10','1405/10/07','cut')[0]
 assert.equal(missing.actual.total,3);assert.equal(missing.variance,null);assert.equal(missing.remaining,null)
 const finished=stagePeriodMetrics([row],'1405/10/01','1405/10/10','1405/10/06','finished')[0]
 assert.equal(finished.targetElapsed.total,8);assert.equal(finished.actual.total,2);assert.equal(finished.remaining,null)
})
test('receipt final map excludes raw cuts, duplicates and mismatched units; Google distinct source',()=>{
 const events=[{event_id:'1',final_equivalent:1,product_code:'4010001',display_unit:'ست',receipt_date:'1405/10/05',receipt_quantity:7},{event_id:'1',final_equivalent:1,product_code:'4010001',display_unit:'ست',receipt_date:'1405/10/05',receipt_quantity:7},{event_id:'2',final_equivalent:0,product_code:'4010001',display_unit:'ست',receipt_date:'1405/10/05',receipt_quantity:100}]
 const map=finalReceiptMap(events)
 assert.equal(map.get(eventKey('4010001','ست','1405/10/05')),7)
 const actual=stagePeriodMetrics([row],'1405/10/01','1405/10/10','1405/10/05','finished',map)[0]
 assert.equal(actual.actual.total,7)
 const google=googleApprovedMap([{source:'google',status:'approved',date:'1405/10/05',rows:[{code:'4010001',unit:'ست',quantity:7}]},{source:'website',status:'approved',date:'1405/10/05',rows:[{code:'4010001',unit:'ست',quantity:7}]}])
 assert.equal(google.get(eventKey('4010001','ست','1405/10/05')),7)
})

test('intermediate receipts never count as completed sets or invented target',()=>{const r=intermediatePeriodMetrics([{center_code:'1011',final_equivalent:0,receipt_date:'1405/09/20',source_unit:'عدد',receipt_quantity:12},{center_code:'1005',final_equivalent:1,receipt_date:'1405/09/20',source_unit:'عدد',receipt_quantity:60}],[],'1405/09/01','1405/09/30','1405/09/29',true)[0];assert.equal(r.actual.total,12);assert.equal(r.target.total,null);assert.equal(r.remaining,null);assert.equal(r.source,'رسید مرحله میانی تولید')})

test('period product rows match exact SKU/unit, retain unplanned actual without fabricated goal',()=>{const events=[{date:'1405/10/05',code:'4010001',name:'ست',unit:'ست',quantity:2,source:'رسید'},{date:'1405/10/05',code:'3010002',name:'تک',unit:'عدد',quantity:4,source:'رسید'},{date:'1405/10/11',code:'4010001',unit:'ست',quantity:99,source:'رسید'}];const products=periodProductProgress([row],events,'1405/10/01','1405/10/10','1405/10/05');const planned=products.find(x=>x.code==='4010001'),unplanned=products.find(x=>x.code==='3010002');assert.equal(planned.target,12);assert.equal(planned.actual,2);assert.equal(planned.remaining,10);assert.equal(unplanned.actual,4);assert.equal(unplanned.target,null);assert.equal(unplanned.remaining,null);assert.equal(unplanned.targetKnown,false)})

test('actual-only period raw cut and set totals align to selected day, no inferred target or mixed units',()=>{
 const mk=(date,stage,quantity,unit='عدد',source='history',status='recorded')=>({date,stage,businessStage:stage,quantity,unit,source,status})
 const rows=[mk('1405/09/01','cut',3),mk('1405/09/01','cut',7),mk('1405/09/01','set',4,'ست'),mk('1405/09/02','cut',99),mk('1405/09/01','cut',100,'ست'),mk('1405/09/01','cut',3,'عدد','website','registered'),mk('1405/09/01','intermediate',8,'عدد','inbox','pending')]
 const cut=actualOnlyStageMetrics(rows,'cut','1405/09/01','1405/09/30','1405/09/01')
 assert.equal(cut.length,1);assert.equal(cut[0].actual.total,10);assert.equal(cut[0].target.total,null);assert.equal(cut[0].remaining,null)
 assert.equal(actualOnlyStageMetrics(rows,'set','1405/09/01','1405/09/30','1405/09/01')[0].actual.total,4)
 assert.deepEqual(actualOnlyStageMetrics(rows,'intermediate','1405/09/01','1405/09/30','1405/09/01'),[])
})

test('stage period product list agrees with exact actual-only summary',()=>{
 const rows=[{code:'a',name:'A',date:'1405/09/01',businessStage:'cut',quantity:3,unit:'عدد',source:'history',status:'recorded'},{code:'b',name:'B',date:'1405/09/01',businessStage:'cut',quantity:7,unit:'عدد',source:'history',status:'recorded'},{code:'a',date:'1405/09/01',businessStage:'cut',quantity:3,unit:'عدد',source:'website',status:'registered'}]
 const products=actualOnlyStageProducts(rows,'cut','1405/09/01','1405/09/30','1405/09/01')
 assert.deepEqual(products.map(r=>r.quantity),[3,7]);assert.equal(products.reduce((n,r)=>n+r.quantity,0),actualOnlyStageMetrics(rows,'cut','1405/09/01','1405/09/30','1405/09/01')[0].actual.total)
})

test('current-month verified production combines independent days and SKUs without counting overlapping sources twice',()=>{
 const date='1405/10/01',next='1405/10/02',code='sample-a'
 const receipt=(id,quantity,final=1)=>({event_id:id,receipt_date:date,product_code:code,product_name:'نمونه الف',display_unit:'عدد',receipt_quantity:quantity,final_equivalent:final})
 const receipts=[receipt('r1',20),receipt('r1',20),receipt('r2',3),receipt('cut',99,0)]
 const site=[{date,code,unit:'عدد',quantity:23,recordType:'packing-approval'},{date:next,code,unit:'عدد',quantity:10,recordType:'packing-approval'},{date,code:'sample-b',unit:'ست',quantity:7,recordType:'packing-approval'},{date,code:'pending',unit:'ست',quantity:8,recordType:'packing-report'}]
 const reports=[{date:next,source:'google',kind:'packing',status:'approved',rows:[{code,unit:'عدد',quantity:10},{code:'sample-c',unit:'ست',quantity:4}]},{date,source:'inbox',native:true,status:'approved',rows:[{code:'sample-d',unit:'عدد',stage:'pack',quantity:2},{code:'cut-only',unit:'عدد',stage:'cut',quantity:99}]},{date,source:'inbox',native:true,status:'pending',rows:[{code:'pending',unit:'ست',stage:'pack',quantity:8}]}]
 const events=finalProductionEvents(receipts,site,reports,[{code,unit:'عدد',actual:{[date]:{finish:23,finishVerified:true},'1405/10/03':{finish:'۰',finishVerified:true}}}])
 const map=finalProductionEventMap(events)
 assert.equal(map.get(eventKey(code,'عدد',date)),23)
 assert.equal(map.get(eventKey(code,'عدد',next)),10)
 assert.equal(map.get(eventKey('sample-b','ست',date)),7)
 assert.equal(map.get(eventKey('sample-c','ست',next)),4)
 assert.equal(map.get(eventKey('sample-d','عدد',date)),2)
 assert.equal(map.get(eventKey(code,'عدد','1405/10/03')),0)
 assert.equal(map.has(eventKey('cut-only','عدد',date)),false)
 assert.equal(map.has(eventKey('pending','ست',date)),false)
})
test('actual stage retains new site reports on distinct days and products',()=>{
 const mk=(date,code,source,quantity)=>({date,code,businessStage:'cut',unit:'عدد',source,quantity,status:source==='history'?'recorded':'registered'})
 const rows=[mk('1405/10/01','a','history',10),mk('1405/10/01','a','website',10),mk('1405/10/01','b','website',7),mk('1405/10/02','a','website',5)]
 assert.equal(actualOnlyStageMetrics(rows,'cut','1405/10/01','1405/10/03','1405/10/02')[0].actual.total,22)
})

test('period metrics include actual receipts before plan start without adding a goal',()=>{
 const r={...row,offPlanActual:[{date:'1405/10/01',actualFinish:12,actualCut:null}]}
 const m=stagePeriodMetrics([r],'1405/10/01','1405/10/10','1405/10/05','finished')[0]
 assert.equal(m.targetElapsed.total,4)
 assert.equal(m.actual.total,14)
 assert.equal(m.variance,10)
})
