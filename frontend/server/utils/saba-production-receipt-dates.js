import {solar,weekDates} from '../../shared/saba-survey.mjs'

const receiptFields=['event_id','workshop','receipt_date','receipt_number','receipt_item_id','receipt_header_id','fiscal_period','order_number','order_id','product_code','product_name','source_unit','display_unit','receipt_quantity','center_code','stage','warehouse','final_equivalent','source_file','source_row','source_as_of']

// Workshop 1's production forms are dated on the production day, while the
// linked warehouse receipt is usually posted the next day. Do not edit the
// accounting date or assume all receipts are late: require the actual linked
// order and exactly one valid Persian-calendar day between the dates.
export function receiptProductionDate(row){
 const receipt=row.receipt_date,order=row.linked_order_date
 if(String(row.workshop)==='1'&&solar(receipt)===receipt&&solar(order)===order&&weekDates(order)[1]===receipt)return order
 return receipt
}

export async function readProductionReceipts(db,names,shop,from,to,limit=1500,today=null){
 if(!names.has('saba_sepidar_daily_receipts'))return {receipts:[],truncated:false,invalid:false}
 if(solar(from)!==from||solar(to)!==to||from>to)throw Error('invalid production date range')
 const linked=shop==='1'&&names.has('saba_sepidar_daily_orders')
 const end=linked?(weekDates(to)[1]||to):to
 const join=linked?" LEFT JOIN saba_sepidar_daily_orders o ON o.fiscal_period=r.fiscal_period AND o.order_id=r.order_id AND o.order_number=r.order_number AND o.workshop=r.workshop AND o.product_code=r.product_code AND o.center_code=r.center_code AND o.display_unit=r.display_unit AND o.order_date<=o.source_as_of":""
 const fields=receiptFields.map(f=>'r.'+f).join(',')
 const query="SELECT "+fields+(linked?",o.order_date AS linked_order_date":"")+" FROM saba_sepidar_daily_receipts r"+join+" WHERE r.workshop=? AND r.receipt_date>=? AND r.receipt_date<=?"+(today?" AND r.source_as_of<=?":"")+" ORDER BY r.receipt_date,r.event_id LIMIT "+(limit+1)
 const {results}=await db.prepare(query).bind(shop,from,end,...(today?[today]:[])).all()
 let invalid=false
 const seen=new Set(),receipts=[]
 for(const row of results.slice(0,limit)){
  const date=receiptProductionDate(row)
  if(String(row.workshop)!==shop||solar(row.receipt_date)!==row.receipt_date||solar(row.source_as_of)!==row.source_as_of||row.receipt_date>row.source_as_of||today&&row.source_as_of>today||typeof row.event_id!=='string'||seen.has(row.event_id)||typeof row.receipt_quantity!=='number'||!Number.isFinite(row.receipt_quantity)||row.receipt_quantity<0){invalid=true;continue}
  seen.add(row.event_id)
  if(date<from||date>to)continue
  const {linked_order_date,...receipt}=row
  receipts.push({...receipt,production_date:date})
 }
 return {receipts,truncated:results.length>limit,invalid}
}
