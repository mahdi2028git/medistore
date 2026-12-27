import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
import {receivedWorkshopReports} from '../../utils/saba-received-reports.js'
import {unifiedProductionReports} from '../../utils/saba-unified-production-reports.js'
import {selectedDayProduction,paperPendingRows} from '../../../shared/saba-selected-day-production.mjs'
export default defineEventHandler(async event=>{
 const scope=await requireInternalProduction(event),q=getQuery(event),date=typeof q.date==='string'?q.date:'',today=tehranToday()
 if(solar(date)!==date)throw createError({statusCode:400,statusMessage:'تاریخ معتبر لازم است'})
 const shop=typeof q.workshop==='string'?q.workshop:'',shops=shop==='all'?[...scope.allowed]:scope.allowed.includes(shop)?[shop]:[]
 // A single-workshop account cannot request all workshops or alter allowed scope.
 if(!shops.length||shop==='all'&&shops.length!==2)throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})
 if(date>today)return {date,shop,actual:[],pending:[],partial:false,future:true}
 const db=event.context.cloudflare?.env?.DB;if(!db)throw createError({statusCode:503,statusMessage:'گزارش‌ها در دسترس نیستند'})
 const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_sepidar_daily_receipts','saba_cutting_daily','saba_daily_inbox','saba_google_approved','saba_operator_report_review_audit','saba_paper_report_inbox_v1','saba_report_owner_state_v1')").all()).results.map(r=>r.name)),actual=[],pending=[]
 let partial=false
 for(const w of shops){
  let receipts=[],truncated=false,received={reports:[]}
  if(names.has('saba_sepidar_daily_receipts'))try{const {results}=await db.prepare("SELECT event_id,workshop,receipt_date,source_as_of,product_code,product_name,center_code,stage,final_equivalent,source_unit,display_unit,receipt_quantity FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date=? AND source_as_of>=receipt_date AND source_as_of<=? ORDER BY event_id LIMIT 1001").bind(w,date,today).all();truncated=results.length>1000;receipts=results.slice(0,1000).filter(r=>{const valid=solar(r.source_as_of)===r.source_as_of&&r.receipt_date===date&&String(r.workshop)===w;if(!valid)partial=true;return valid})}catch{partial=true}else partial=true
  try{received=await receivedWorkshopReports(db,names,date.slice(0,7),w,today,date)}catch{partial=true}
  const unified=unifiedProductionReports({receipts,truncated},received,date.slice(0,7),w)
  const view=selectedDayProduction(unified.rows,date,w);actual.push(...view.actual);pending.push(...view.pending);partial=partial||view.partial||unified.invalid||unified.truncated
  if(names.has('saba_paper_report_inbox_v1'))try{
   const owner=names.has('saba_report_owner_state_v1'),payload=owner?"COALESCE(o.display_payload,i.checked_payload,i.original_payload)":"COALESCE(i.checked_payload,i.original_payload)",join=owner?" LEFT JOIN saba_report_owner_state_v1 o ON o.record_key=('paper:'||i.source_sha||':'||i.page) WHERE COALESCE(o.state,'active')='active'":" WHERE 1=1"
   const sql="WITH source AS (SELECT i.source_sha||':'||i.page AS id,i.status,"+payload+" AS p FROM saba_paper_report_inbox_v1 i"+join+") SELECT id,status,json_extract(p,'$.date') AS date,json_extract(p,'$.shop') AS shop,json_extract(p,'$.stage') AS stage,json_extract(p,'$.rows') AS rows FROM source WHERE json_valid(p) AND CAST(json_extract(p,'$.shop') AS TEXT)=? AND replace(json_extract(p,'$.date'),'-','/')=? AND COALESCE(json_extract(p,'$.precision'),'day')='day' ORDER BY id LIMIT 1001"
   const {results}=await db.prepare(sql).bind(w,date).all(),paper=paperPendingRows(results.slice(0,1000),date,w,solar)
   pending.push(...paper.pending);partial=partial||paper.partial||results.length>1000
  }catch{partial=true}
 }
 return {date,shop,actual,pending,partial,future:false}
})
