import {solar,monthDates} from '../../shared/saba-survey.mjs'
import {readProductionReceipts} from './saba-production-receipt-dates.js'
const validDate=(date,month)=>typeof date==='string'&&solar(date)===date&&date.slice(0,7)===month
const quantity=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0
const select=(x,fields)=>Object.fromEntries(fields.map(k=>[k,x[k]??null]))
const orderFields=['event_id','workshop','order_date','fiscal_period','order_number','order_id','product_code','product_name','source_unit','display_unit','requested_quantity','center_code','stage','final_equivalent','source_file','source_row','source_as_of']
const receiptFields=['event_id','workshop','receipt_date','receipt_number','receipt_item_id','receipt_header_id','fiscal_period','order_number','order_id','product_code','product_name','source_unit','display_unit','receipt_quantity','center_code','stage','warehouse','final_equivalent','source_file','source_row','source_as_of']
export async function historicalWorkshopTimeline(db,names,month,workshop){
 let truncated=false,invalid=false
 const safe=(rows,dateField,quantityField,fields)=>{
  if(rows.length>1500)truncated=true
  const seen=new Set(),out=[]
  for(const row of rows.slice(0,1500)){
   if(String(row.workshop)!==workshop||!validDate(row[dateField],month)||!quantity(row[quantityField])||typeof row.event_id!=='string'||seen.has(row.event_id)||solar(row.source_as_of)!==row.source_as_of||row[dateField]>row.source_as_of){invalid=true;continue}
   seen.add(row.event_id);out.push(select(row,fields))
  }return out
 }
 const result={orders:[],receipts:[],orderModelCodes:[],orderSourceAvailable:names.has('saba_sepidar_daily_orders'),receiptSourceAvailable:names.has('saba_sepidar_daily_receipts'),ordersAsOf:null,receiptsAsOf:null}
 if(result.orderSourceAvailable){
  const {results}=await db.prepare("SELECT "+orderFields.join(',')+" FROM saba_sepidar_daily_orders WHERE workshop=? AND order_date>=? AND order_date<=? ORDER BY order_date,event_id LIMIT 1501").bind(workshop,month+'/01',month+'/31').all()
  result.orders=safe(results,'order_date','requested_quantity',orderFields)
  const codes=await db.prepare("SELECT DISTINCT product_code FROM saba_sepidar_daily_orders WHERE workshop=? AND requested_quantity>0 ORDER BY product_code LIMIT 2001").bind(workshop).all()
  if(codes.results.length>2000)truncated=true
  result.orderModelCodes=codes.results.slice(0,2000).map(r=>String(r.product_code)).filter(code=>/^\d{1,32}$/.test(code))
  result.ordersAsOf=(await db.prepare("SELECT MAX(source_as_of) AS asof FROM saba_sepidar_daily_orders WHERE workshop=?").bind(workshop).first())?.asof??null
 }
 if(result.receiptSourceAvailable){
  const {results}=await db.prepare("SELECT "+receiptFields.join(',')+" FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date>=? AND receipt_date<=? ORDER BY receipt_date,event_id LIMIT 1501").bind(workshop,month+'/01',month+'/31').all()
  result.receipts=safe(results,'receipt_date','receipt_quantity',receiptFields)
  // Raw receipt dates remain available to accounting/receipt consumers.
  const production=await readProductionReceipts(db,names,workshop,month+'/01',monthDates(month+'/01').at(-1))
  result.productionReceipts=production.receipts
  truncated||=production.truncated;invalid||=production.invalid
  result.receiptsAsOf=(await db.prepare("SELECT MAX(source_as_of) AS asof FROM saba_sepidar_daily_receipts WHERE workshop=?").bind(workshop).first())?.asof??null
 }
 return {...result,truncated,invalid}
}

