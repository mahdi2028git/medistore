import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {solar,tehranToday,weekDates} from '../../../shared/saba-survey.mjs'
import {receivedWorkshopReports} from '../../utils/saba-received-reports.js'
import {readProductionReceipts} from '../../utils/saba-production-receipt-dates.js'
import {calendarSepidarRegistration,paperMatchesRegistered} from '../../utils/saba-calendar-sepidar-registration.js'
import {unifiedProductionReports} from '../../utils/saba-unified-production-reports.js'
import {selectedDayProduction,paperPendingRows} from '../../../shared/saba-selected-day-production.mjs'
import {paperDailyProduction} from '../../../shared/saba-paper-registration.mjs'
export default defineEventHandler(async event=>{
 const scope=await requireInternalProduction(event),q=getQuery(event),date=typeof q.date==='string'?q.date:'',today=tehranToday()
 if(solar(date)!==date)throw createError({statusCode:400,statusMessage:'تاریخ معتبر لازم است'})
 const shop=typeof q.workshop==='string'?q.workshop:'',shops=shop==='all'?[...scope.allowed]:scope.allowed.includes(shop)?[shop]:[]
 // A single-workshop account cannot request all workshops or alter allowed scope.
 if(!shops.length||shop==='all'&&shops.length!==2)throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})
 if(date>today)return {date,shop,actual:[],pending:[],partial:false,future:true}
 const db=event.context.cloudflare?.env?.DB;if(!db)throw createError({statusCode:503,statusMessage:'گزارش‌ها در دسترس نیستند'})
 const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_sepidar_daily_receipts','saba_sepidar_daily_orders','saba_cutting_daily','saba_daily_inbox','saba_google_approved','saba_operator_report_review_audit','saba_paper_report_inbox_v1','saba_report_owner_state_v1','saba_paper_sepidar_match_v1','saba_sepidar_order_header_v1','saba_sepidar_order_import_v1')").all()).results.map(r=>r.name)),actual=[],pending=[],postingReceipts=[]
 let partial=false,activeAsOf=null
 if(names.has('saba_sepidar_order_import_v1'))try{activeAsOf=(await db.prepare("SELECT MAX(source_as_of) AS asof FROM saba_sepidar_order_import_v1 WHERE status='active'").first())?.asof??null}catch{partial=true}
 for(const w of shops){
  let receipts=[],truncated=false,received={reports:[]},registeredOrders=[]
  if(names.has('saba_sepidar_daily_receipts'))try{
   const projected=await readProductionReceipts(db,names,w,date,date,1000,today)
   receipts=projected.receipts;truncated=projected.truncated;partial||=projected.invalid
  }catch{partial=true}else partial=true
  try{
   const registration=await calendarSepidarRegistration(db,names,w,date,today,receipts)
   receipts=registration.receipts;registeredOrders=registration.orders;partial||=registration.partial
  }catch{partial=true}
  if(names.has('saba_sepidar_daily_receipts')&&names.has('saba_sepidar_daily_orders'))try{
   const posted=(await db.prepare("SELECT DISTINCT r.event_id,r.product_code AS code,r.product_name AS name,r.display_unit AS unit,r.receipt_quantity AS quantity,r.receipt_date AS receiptDate,o.order_date AS productionDate FROM saba_sepidar_daily_receipts r JOIN saba_sepidar_daily_orders o ON o.fiscal_period=r.fiscal_period AND o.order_id=r.order_id AND o.order_number=r.order_number AND o.workshop=r.workshop AND o.product_code=r.product_code AND o.center_code=r.center_code AND o.display_unit=r.display_unit WHERE r.workshop=? AND r.receipt_date=? AND r.source_as_of<=? AND r.receipt_quantity>0 AND o.order_date<r.receipt_date LIMIT 501").bind(w,date,today).all()).results
   if(w==='1')for(const r of posted.slice(0,500))if(weekDates(r.productionDate)[1]===date)postingReceipts.push({...r,shop:w})
   partial||=posted.length>500
  }catch{partial=true}
  try{received=await receivedWorkshopReports(db,names,date.slice(0,7),w,today,date)}catch{partial=true}
  const unified=unifiedProductionReports({receipts,truncated},received,date.slice(0,7),w)
  const meta=new Map(receipts.map(r=>[r.event_id,{evidence:r.calendar_evidence??'receipt',mismatch:r.calendar_mismatch===true}]))
  for(const row of unified.rows)if(row.source==='history'){const info=meta.get(row.sourceRef);if(info){row.registrationEvidence=info.evidence;row.registrationMismatch=info.mismatch}}
  const view=selectedDayProduction(unified.rows,date,w);actual.push(...view.actual);pending.push(...view.pending);partial=partial||view.partial||unified.invalid||unified.truncated
  if(names.has('saba_paper_report_inbox_v1'))try{
   const owner=names.has('saba_report_owner_state_v1'),payload=owner?"COALESCE(o.display_payload,i.checked_payload,i.original_payload)":"COALESCE(i.checked_payload,i.original_payload)",join=owner?" LEFT JOIN saba_report_owner_state_v1 o ON o.record_key=('paper:'||i.source_sha||':'||i.page) WHERE COALESCE(o.state,'active')='active'":" WHERE 1=1"
   const matching=names.has('saba_paper_sepidar_match_v1')
   const sourceJoin=matching?join.replace(' WHERE '," LEFT JOIN saba_paper_sepidar_match_v1 m ON m.source_sha=i.source_sha AND m.page=i.page WHERE "):join
   const sql="WITH source AS (SELECT i.source_sha||':'||i.page AS id,i.status,"+payload+" AS p,"+(matching?"m.match_payload,m.match_orders":"NULL AS match_payload,NULL AS match_orders")+" FROM saba_paper_report_inbox_v1 i"+sourceJoin+") SELECT id,status,json_extract(p,'$.date') AS date,json_extract(p,'$.shop') AS shop,json_extract(p,'$.stage') AS stage,json_extract(p,'$.rows') AS rows,p AS effective_payload,match_payload,match_orders FROM source WHERE json_valid(p) AND CAST(json_extract(p,'$.shop') AS TEXT)=? AND replace(json_extract(p,'$.date'),'-','/')=? AND COALESCE(json_extract(p,'$.precision'),'day')='day' ORDER BY id LIMIT 1001"
   const {results}=await db.prepare(sql).bind(w,date).all()
   const remaining=results.slice(0,1000).filter(r=>!paperMatchesRegistered(r,registeredOrders))
   const confirmed=paperDailyProduction(remaining,date,w,solar,activeAsOf,view.actual)
   actual.push(...confirmed.actual)
   const paper=paperPendingRows(confirmed.pendingRecords,date,w,solar)
   pending.push(...paper.pending);partial=partial||confirmed.partial||paper.partial||results.length>1000
  }catch{partial=true}
 }
 return {date,shop,actual,pending,postingReceipts,partial,future:false}
})

