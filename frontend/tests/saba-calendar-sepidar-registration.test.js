import test from 'node:test'
import assert from 'node:assert/strict'
import {calendarSepidarRegistration,paperMatchesRegistered} from '../server/utils/saba-calendar-sepidar-registration.js'
import {selectedDayProduction} from '../shared/saba-selected-day-production.mjs'
import {unifiedProductionReports} from '../server/utils/saba-unified-production-reports.js'
const names=new Set(['saba_sepidar_daily_orders','saba_sepidar_order_header_v1','saba_sepidar_order_import_v1','saba_sepidar_daily_receipts'])
const date='1405/10/07',today='1405/10/08',shop='1'
const row={event_id:'o1',workshop:shop,order_date:date,source_as_of:today,fiscal_period:'2',order_id:'1023',order_number:'392',product_code:'2040027',product_name:'برش MRI',center_code:'1002',stage:'برش',source_unit:'عدد',display_unit:'عدد',final_equivalent:0,actual_production:7385,linked_receipt_quantity:0,linked_receipts:0}
const db=rows=>({prepare:sql=>({bind(...args){assert.match(sql,/i.status='active'/);assert.match(sql,/h.actual_production>0/);assert.equal(args[2],shop);return {all:async()=>({results:rows})}}})})
test('actual positive order is calendar evidence even before receipt, without inventing order requested quantity',async()=>{
 const x=await calendarSepidarRegistration(db([row]),names,shop,date,today,[])
 assert.equal(x.receipts[0].receipt_quantity,7385);assert.equal(x.receipts[0].calendar_evidence,'order');assert.equal(x.orders[0].actual,7385)
 const u=unifiedProductionReports({receipts:x.receipts},{reports:[]},date.slice(0,7),shop);u.rows[0].registrationEvidence='order'
 const v=selectedDayProduction(u.rows,date,shop);assert.equal(v.actual[0].quantity,7385);assert.equal(v.actual[0].registrationEvidence,'order')
})
test('one exact order with receipt is counted once on its order date; prior order receipts are not repeated',async()=>{
 const receipt={...row,event_id:'actual-receipt',receipt_date:today,receipt_quantity:7385}
 const x=await calendarSepidarRegistration(db([{...row,linked_receipt_quantity:7385,linked_receipts:1}]),names,shop,date,today,[receipt])
 assert.equal(x.receipts.length,1);assert.equal(x.receipts[0].calendar_evidence,'receipt')
 const previous=await calendarSepidarRegistration(db([{...row,linked_receipt_quantity:7385,linked_receipts:1}]),names,shop,today,today,[receipt])
 assert.equal(previous.receipts.length,0)
 const mismatch=await calendarSepidarRegistration(db([{...row,linked_receipt_quantity:7384,linked_receipts:1}]),names,shop,date,today,[receipt])
 assert.equal(mismatch.receipts[0].receipt_quantity,7384);assert.equal(mismatch.partial,true)
 const foreign={...receipt,workshop:'2'};const notMatched=await calendarSepidarRegistration(db([row]),names,shop,date,today,[foreign])
 assert.equal(notMatched.receipts.length,2)
})
test('reviewed paper link hides only the unchanged form with currently verified source identity',async()=>{
 const x=await calendarSepidarRegistration(db([row]),names,shop,date,today,[])
 const p={match_payload:'original',effective_payload:'original',match_orders:JSON.stringify([{orderId:'1023',orderNumber:'392',code:'2040027',unit:'عدد',actual:7385,stage:'برش'}])}
 assert.equal(paperMatchesRegistered(p,x.orders),true);assert.equal(paperMatchesRegistered({...p,effective_payload:'corrected'},x.orders),false);assert.equal(paperMatchesRegistered(p,[{...x.orders[0],actual:7386}]),false)
})

test('an explicitly confirmed paper production date moves the order, never counts it on both dates',async()=>{
 const registered='1405/10/06',physical='1405/10/05',o={...row,workshop:'2',order_id:'1007',order_number:'378',order_date:registered,product_code:'4200011',actual_production:250,stage:'دوخت و بسته‌بندی کیف'}
 const linked={order_id:o.order_id,paper_date:physical,registered_date:registered,order_number:o.order_number,code:o.product_code,unit:o.display_unit,actual:o.actual_production,stage:o.stage}
 const n=new Set([...names,'saba_paper_sepidar_match_v1','saba_paper_report_inbox_v1'])
 const d={prepare(sql){return {bind(){return {all:async()=>({results:sql.includes('json_each(m.match_orders)')?[linked]:[o]})}}}}}
 const a=await calendarSepidarRegistration(d,n,'2',physical,today,[]);assert.equal(a.receipts.length,1);assert.equal(a.receipts[0].production_date,physical);assert.equal(a.receipts[0].receipt_date,registered)
 const b=await calendarSepidarRegistration(d,n,'2',registered,today,[]);assert.equal(b.receipts.length,0)
})
