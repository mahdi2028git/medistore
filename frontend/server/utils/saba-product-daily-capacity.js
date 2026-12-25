import {tehranToday,solar,monthDates} from '../../shared/saba-survey.mjs'
import {previousCapacityMonths} from '../../shared/saba-observed-daily-capacity.mjs'
import {productDailyCapacity} from '../../shared/saba-product-daily-capacity.mjs'
import {receivedWorkshopReports} from './saba-received-reports.js'
import {unifiedProductionReports} from './saba-unified-production-reports.js'
import {savedProductionPlan} from './saba-production-settings.js'
export async function readProductDailyCapacity(db,shop,month,today=tehranToday()){
 const months=[...previousCapacityMonths(month),month],from=months[0]+'/01',last=monthDates(month+'/01').at(-1),through=last&&today<last?today:last
 const initial={asOf:today,from,through,records:[],partial:false,truncated:false}
 if(!last||solar(from)!==from||!through||from>through)return initial
 const {results}=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_sepidar_daily_receipts','saba_cutting_daily','saba_daily_inbox','saba_google_approved','saba_operator_report_review_audit','saba_production_plan_settings')").all()
 const names=new Set(results.map(r=>r.name)),covered=months.filter(m=>m+'/01'<=through)
 const receipts=names.has('saba_sepidar_daily_receipts')?(await db.prepare("SELECT event_id,workshop,receipt_date,source_as_of,product_code,product_name,center_code,final_equivalent,source_unit,display_unit,receipt_quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date>=? AND receipt_date<=? AND final_equivalent=1 ORDER BY receipt_date,event_id LIMIT 5001").bind(shop,from,through).all()).results:[]
 if(receipts.length>5000)return {...initial,partial:true,truncated:true}
 let partial=false
 const history=receipts.filter(r=>{const ok=solar(r.receipt_date)===r.receipt_date&&solar(r.source_as_of)===r.source_as_of&&r.receipt_date<=r.source_as_of;if(!ok)partial=true;return ok})
 const projected=[],closed=new Set(['1405/10/01'])
 // Bounded four-month range; reuse the existing audited report projection,
 // which validates native approvals and links website packing confirmations.
 for(const m of covered){
  const received=await receivedWorkshopReports(db,names,m,shop,today)
  const unified=unifiedProductionReports({receipts:history.filter(r=>r.receipt_date.startsWith(m+'/'))},received,m,shop)
  if(unified.truncated)return {...initial,partial:true,truncated:true}
  partial||=unified.invalid
  projected.push(...unified.rows.filter(r=>r.date<=through))
  if(names.has('saba_production_plan_settings'))for(const date of (await savedProductionPlan(db,m,shop,true))?.plan?.closed??[])closed.add(date)
 }
 const daily=productDailyCapacity(projected,{shop,from,through,closed:[...closed],today})
 return {...initial,...daily,partial:partial||daily.partial}
}
