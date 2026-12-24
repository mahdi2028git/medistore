import {solar,tehranToday} from '../../shared/saba-survey.mjs'
import {observedDailyCapacity} from './saba-observed-daily-capacity.js'
const orderFields=['event_id','workshop','order_date','fiscal_period','order_number','order_id','product_code','product_name','source_unit','display_unit','requested_quantity','center_code','stage','final_equivalent','source_file','source_row','source_as_of']
const receiptFields=['event_id','workshop','receipt_date','receipt_number','receipt_item_id','receipt_header_id','fiscal_period','order_number','order_id','product_code','product_name','source_unit','display_unit','receipt_quantity','center_code','stage','warehouse','final_equivalent','source_file','source_row','source_as_of']
const select=(r,fields)=>Object.fromEntries(fields.map(k=>[k,r[k]??null]))
const validScope=(month,workshop)=>typeof month==='string'&&solar(month+'/01')===month+'/01'&&['1','2'].includes(workshop)
export function normalizeMongoCalendar(payload,month,workshop,today=tehranToday()){
 if(!validScope(month,workshop)||payload?.schemaVersion!==1||payload.workshop!==workshop||payload.month!==month||solar(payload.asOf)!==payload.asOf||payload.asOf>today||!Array.isArray(payload.days)||payload.days.length>366)throw Error('Invalid calendar source')
 const orders=[],receipts=[],seenDays=new Set(),seenOrders=new Set(),seenReceipts=new Set()
 function rows(day,list,fields,dateField,qtyField,seen,out){
  if(!Array.isArray(list)||list.length>250)throw Error('Invalid row list')
  for(const r of list){
   if(!r||r.workshop!==workshop||r[dateField]!==day||typeof r.event_id!=='string'||seen.has(r.event_id)||solar(r.source_as_of)!==r.source_as_of||r.source_as_of>payload.asOf||day>r.source_as_of||typeof r.product_code!=='string'||!r.product_code||typeof r.source_unit!=='string'||typeof r.display_unit!=='string'||!Number.isFinite(r[qtyField])||r[qtyField]<0||![0,1].includes(r.final_equivalent))throw Error('Invalid calendar row')
   seen.add(r.event_id);out.push(select(r,fields))
  }
 }
 for(const day of payload.days){
  if(!day||day.workshop!==workshop||solar(day.date)!==day.date||day.date>payload.asOf||day.date.slice(0,7)>month||seenDays.has(day.date))throw Error('Invalid calendar day')
  seenDays.add(day.date)
  rows(day.date,day.orders,orderFields,'order_date','requested_quantity',seenOrders,orders)
  rows(day.date,day.receipts,receiptFields,'receipt_date','receipt_quantity',seenReceipts,receipts)
 }
 const historical={orders:orders.filter(r=>r.order_date.slice(0,7)===month),receipts:receipts.filter(r=>r.receipt_date.slice(0,7)===month),orderModelCodes:[...new Set(orders.filter(r=>r.requested_quantity>0).map(r=>r.product_code))].sort(),orderSourceAvailable:true,receiptSourceAvailable:true,ordersAsOf:payload.asOf,receiptsAsOf:payload.asOf,truncated:false,invalid:false}
 const months=[...new Set(receipts.map(r=>r.receipt_date.slice(0,7)))].sort()
 return {historical,observedCapacity:observedDailyCapacity(receipts,months,workshop)}
}
// Optional server-only gateway. No client-side credentials, no public scope, no
// direct Atlas ACL changes. An unconfigured or unavailable gateway leaves D1
// as the existing source. Do not mark the Mongo read path active before verification.
export async function readMongoCalendar(env,month,workshop,fetcher=globalThis.fetch){
 if(!validScope(month,workshop))return null
 const gateway=env?.SABA_MONGO_CALENDAR_GATEWAY,url=env?.SABA_MONGO_CALENDAR_URL,token=env?.SABA_MONGO_CALENDAR_TOKEN
 if((!gateway&&!url)||typeof token!=='string'||token.length<32)return null
 try{
  const target=gateway?new URL('https://mongo-calendar.internal/v1/calendar'):new URL(url)
  if(target.protocol!=='https:'||target.username||target.password||target.search||target.hash||target.pathname!=='/v1/calendar')return null
  target.searchParams.set('month',month);target.searchParams.set('workshop',workshop)
  const options={method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)}
  const response=await (gateway?gateway.fetch(target.toString(),options):fetcher(target.toString(),options))
  if(!response.ok||!/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''))return null
  const length=Number(response.headers.get('content-length'));if(Number.isFinite(length)&&length>3000000)return null
  const text=await response.text();if(text.length>3000000)return null
  return normalizeMongoCalendar(JSON.parse(text),month,workshop)
 }catch{return null}
}
