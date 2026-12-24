import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeMongoCalendar,readMongoCalendar} from '../server/utils/saba-mongo-calendar.js'
import {createCalendarGateway} from '../../backend/saba-mongo-calendar-gateway.mjs'
const token='test-token-long-enough-for-private-gateway-0123'
const base={workshop:'1',product_code:'2040001',product_name:'cut model',source_unit:'عدد',display_unit:'عدد',center_code:'1002',stage:'برش',final_equivalent:0,source_as_of:'1405/09/29'}
const days=[{workshop:'1',date:'1405/09/01',orders:[{...base,event_id:'order:2:1',order_date:'1405/09/01',requested_quantity:3}],receipts:[{...base,event_id:'receipt:1:1',receipt_date:'1405/09/01',receipt_quantity:10}]}]
const payload={schemaVersion:1,workshop:'1',month:'1405/09',asOf:'1405/09/29',days}
test('valid Mongo snapshot preserves existing historical shape and exact actual/ordered quantities',()=>{
 const x=normalizeMongoCalendar(payload,'1405/09','1','1405/10/04')
 assert.equal(x.historical.orders[0].requested_quantity,3);assert.equal(x.historical.receipts[0].receipt_quantity,10)
 assert.deepEqual(x.historical.orderModelCodes,['2040001'])
 assert.equal(x.historical.receiptsAsOf,'1405/09/29')
 assert.equal(x.observedCapacity.ranges[0].days[0].quantity,10)
 assert.throws(()=>normalizeMongoCalendar(payload,'1405/09','2','1405/10/04'))
 assert.throws(()=>normalizeMongoCalendar({...payload,days:[...days,...days]},'1405/09','1','1405/10/04'))
})
test('unconfigured or invalid gateway fails closed and leaves D1 fallback available',async()=>{
 let called=0
 const fetcher=async()=>{called++;return new Response('{}',{headers:{'Content-Type':'application/json'}})}
 assert.equal(await readMongoCalendar({},'1405/09','1',fetcher),null);assert.equal(called,0)
 assert.equal(await readMongoCalendar({SABA_MONGO_CALENDAR_URL:'http://example.test/v1/calendar',SABA_MONGO_CALENDAR_TOKEN:token},'1405/09','1',fetcher),null);assert.equal(called,0)
 const env={SABA_MONGO_CALENDAR_URL:'https://example.test/v1/calendar',SABA_MONGO_CALENDAR_TOKEN:token}
 const result=await readMongoCalendar(env,'1405/09','1',async(url,options)=>{assert.match(url,/workshop=1/);assert.equal(options.headers.Authorization,'Bearer '+token);assert.equal(options.redirect,'error');return new Response(JSON.stringify(payload),{headers:{'Content-Type':'application/json'}})})
 assert.equal(result.historical.receipts[0].receipt_quantity,10)
})
test('gateway refuses unauthenticated request and reads only indexed exact workshop/date scope',async()=>{
 let queries=0
 const db={collection(name){assert.equal(name,'production_calendar_days_v1');return {async findOne(q){assert.deepEqual(q,{workshop:'1'});queries++;return {sourceAsOf:'1405/09/29'}},find(q){assert.deepEqual(q,{workshop:'1',date:{$lte:'1405/09/31'}});queries++;return {sort(){return this},limit(){return this},async toArray(){return days}}}}}}
 const handle=createCalendarGateway(db,token),url='https://gateway.test/v1/calendar?month=1405%2F09&workshop=1'
 assert.equal((await handle(new Request(url))).status,403);assert.equal(queries,0)
 const response=await handle(new Request(url,{headers:{Authorization:'Bearer '+token}}));assert.equal(response.status,200);assert.equal(queries,2);assert.equal((await response.json()).days.length,1)
})
