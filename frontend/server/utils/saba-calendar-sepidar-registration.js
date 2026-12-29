import {solar,weekDates} from '../../shared/saba-survey.mjs'

const validQty=q=>typeof q==='number'&&Number.isFinite(q)&&q>0
const identity=r=>[String(r.workshop),r.fiscal_period,r.order_id,r.order_number,r.product_code,r.center_code,r.display_unit].join('|')
const validOrder=(r,shop,today)=>String(r.workshop)===shop&&solar(r.order_date)===r.order_date&&r.order_date<=today&&solar(r.source_as_of)===r.source_as_of&&r.order_date<=r.source_as_of&&r.source_as_of<=today&&validQty(r.actual_production)&&typeof r.order_id==='string'&&typeof r.product_code==='string'&&typeof r.event_id==='string'&&typeof r.display_unit==='string'
const exactJoin="r.fiscal_period=d.fiscal_period AND r.order_id=d.order_id AND r.order_number=d.order_number AND r.workshop=d.workshop AND r.product_code=d.product_code AND r.center_code=d.center_code AND r.display_unit=d.display_unit"

// Calendar evidence only. Keep the actual order date, never post inventory or
// alter the original accounting receipt date. A matched order and its receipt
// are one physical output, even when the receipt is posted on another date.
export async function calendarSepidarRegistration(db,names,shop,date,today,receipts){
 const required=['saba_sepidar_daily_orders','saba_sepidar_order_header_v1','saba_sepidar_order_import_v1','saba_sepidar_daily_receipts']
 if(!required.every(n=>names.has(n)))return {receipts,orders:[],partial:false}
 const next=shop==='1'?weekDates(date)[1]||date:date
 const query="SELECT d.event_id,d.workshop,d.order_date,d.fiscal_period,d.order_id,d.order_number,d.product_code,d.product_name,d.source_unit,d.display_unit,d.center_code,d.stage,d.final_equivalent,d.source_file,d.source_row,d.source_as_of,h.actual_production,COALESCE(SUM(r.receipt_quantity),0) AS linked_receipt_quantity,COUNT(r.event_id) AS linked_receipts FROM saba_sepidar_daily_orders d JOIN saba_sepidar_order_header_v1 h ON h.order_id=d.order_id AND h.workshop=d.workshop AND h.order_date=d.order_date AND h.order_number=d.order_number AND h.product_code=d.product_code AND h.center_code=d.center_code AND h.display_unit=d.display_unit JOIN saba_sepidar_order_import_v1 i ON i.source_sha=h.import_sha AND i.status='active' AND i.source_as_of=d.source_as_of LEFT JOIN saba_sepidar_daily_receipts r ON "+exactJoin+" AND r.receipt_quantity>0 AND r.receipt_date<=? AND r.source_as_of<=? WHERE d.workshop=? AND d.source_as_of<=? AND h.actual_production>0 AND (d.order_date=? OR EXISTS (SELECT 1 FROM saba_sepidar_daily_receipts z WHERE "+exactJoin.replaceAll("r.","z.")+" AND z.receipt_date BETWEEN ? AND ?)) GROUP BY d.event_id ORDER BY d.order_date,d.event_id LIMIT 1001"
 const {results}=await db.prepare(query).bind(today,today,shop,today,date,date,next).all()
 if(results.length>1000)return {receipts,orders:[],partial:true}
 const covered=new Set(),orders=[],synthetic=[];let partial=false
 for(const r of results){
  if(!validOrder(r,shop,today)||covered.has(identity(r))||!Number.isSafeInteger(r.linked_receipts)||r.linked_receipts<0||typeof r.linked_receipt_quantity!=='number'||!Number.isFinite(r.linked_receipt_quantity)||r.linked_receipt_quantity<0){partial=true;continue}
  covered.add(identity(r))
  if(r.order_date!==date)continue
  const hasReceipt=r.linked_receipts>0&&validQty(r.linked_receipt_quantity)
  const quantity=hasReceipt?r.linked_receipt_quantity:r.actual_production
  const evidence=hasReceipt?'receipt':'order'
  // Preserve discrepancies rather than pretending that ordered and received
  // quantities agree. The receipt is more direct production evidence.
  const mismatch=hasReceipt&&Math.abs(quantity-r.actual_production)>0.000001
  partial||=mismatch
  const info={orderId:r.order_id,orderNumber:r.order_number,code:r.product_code,unit:r.display_unit,actual:r.actual_production,stage:r.stage,evidence,quantity}
  orders.push(info)
  synthetic.push({...r,event_id:'calendar-order:'+r.event_id,receipt_date:r.order_date,production_date:r.order_date,receipt_quantity:quantity,calendar_evidence:evidence,calendar_mismatch:mismatch})
 }
 return {receipts:[...receipts.filter(r=>!covered.has(identity(r))),...synthetic],orders,partial}
}

// A reviewed paper association is valid only for the exact effective payload
// and if all linked positive source orders still exist with the same identity.
export function paperMatchesRegistered(paper,orders){
 if(!paper?.match_payload||paper.match_payload!==paper.effective_payload)return false
 let refs;try{refs=JSON.parse(paper.match_orders);if(!Array.isArray(refs)||!refs.length||refs.length>40)return false}catch{return false}
 const seen=new Set()
 return refs.every(ref=>{
  if(!ref||seen.has(ref.orderId))return false;seen.add(ref.orderId)
  return orders.some(o=>o.orderId===ref.orderId&&o.orderNumber===ref.orderNumber&&o.code===ref.code&&o.unit===ref.unit&&o.stage===ref.stage&&o.actual===ref.actual)
 })
}
