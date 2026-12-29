import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {receivedWorkshopReports} from '../../utils/saba-received-reports.js'
import {reportOwnerKey} from '../../../shared/saba-report-owner.mjs'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
export default defineEventHandler(async event=>{
 const scope=await requireInternalProduction(event),q=getQuery(event),month=typeof q.month==='string'?q.month:'',shop=String(q.workshop??''),today=tehranToday()
 if(solar(month+'/01')!==month+'/01')throw createError({statusCode:400,statusMessage:'ماه معتبر لازم است'})
 if(!scope.allowed.includes(shop))throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})
 const db=event.context.cloudflare?.env?.DB;if(!db)throw createError({statusCode:503,statusMessage:'گزارش‌ها در دسترس نیستند'})
 const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_sepidar_order_header_v1','saba_sepidar_order_import_v1','saba_paper_report_inbox_v1','saba_report_owner_state_v1','saba_paper_sepidar_match_v1','saba_daily_inbox','saba_cutting_daily','saba_google_approved','saba_operator_report_review_audit')").all()).results.map(r=>r.name)),dates=new Set()
 let partial=false,overrides=new Map()
 if(names.has('saba_paper_report_inbox_v1')){
  try{
   const owner=names.has('saba_report_owner_state_v1'),p=owner?"COALESCE(o.display_payload,i.checked_payload,i.original_payload)":"COALESCE(i.checked_payload,i.original_payload)",j=owner?" LEFT JOIN saba_report_owner_state_v1 o ON o.record_key=('paper:'||i.source_sha||':'||i.page) WHERE COALESCE(o.state,'active')='active'":" WHERE 1=1"
   const rows=(await db.prepare("WITH src AS (SELECT "+p+" AS p FROM saba_paper_report_inbox_v1 i"+j+") SELECT DISTINCT json_extract(p,'$.date') AS date FROM src,json_each(json_extract(p,'$.rows')) r WHERE json_valid(p) AND CAST(json_extract(p,'$.shop') AS TEXT)=? AND substr(json_extract(p,'$.date'),1,7)=? AND COALESCE(json_extract(p,'$.duplicateEvidence.countAgain'),1)<>0 AND json_type(r.value,'$.quantity') IN ('integer','real') AND json_extract(r.value,'$.quantity')>0").bind(shop,month).all()).results
   for(const r of rows)if(solar(r.date)===r.date&&r.date<=today)dates.add(r.date)
   if(names.has('saba_paper_sepidar_match_v1')){
    const pp="COALESCE(p.checked_payload,p.original_payload)",own=owner?" LEFT JOIN saba_report_owner_state_v1 o ON o.record_key=('paper:'||p.source_sha||':'||p.page)":"",gate=owner?" AND COALESCE(o.state,'active')='active' AND o.display_payload IS NULL":""
    const linked=(await db.prepare("SELECT json_extract(r.value,'$.orderId') AS id,json_extract(r.value,'$.paperDate') AS paperDate,json_extract(r.value,'$.registeredDate') AS registeredDate,json_extract(r.value,'$.actual') AS qty,json_extract(r.value,'$.code') AS code FROM saba_paper_sepidar_match_v1 m JOIN saba_paper_report_inbox_v1 p USING(source_sha,page)"+own+",json_each(m.match_orders) r WHERE m.match_payload="+pp+" AND CAST(json_extract("+pp+",'$.shop') AS TEXT)=? AND json_extract("+pp+",'$.date')=json_extract(r.value,'$.paperDate') AND (substr(json_extract(r.value,'$.paperDate'),1,7)=? OR substr(json_extract(r.value,'$.registeredDate'),1,7)=?)"+gate).bind(shop,month,month,month).all()).results
    for(const r of linked)if(solar(r.paperDate)===r.paperDate&&solar(r.registeredDate)===r.registeredDate&&r.paperDate<=today){if(overrides.has(r.id))overrides.set(r.id,null);else overrides.set(r.id,r)}
   }
  }catch{partial=true}
 }
 if(names.has('saba_sepidar_order_header_v1')&&names.has('saba_sepidar_order_import_v1'))try{
  const ids=[...overrides.keys()],extra=ids.length?" OR h.order_id IN ("+ids.map(()=>'?').join(',')+")":""
  const orders=(await db.prepare("SELECT h.order_id AS id,h.order_date AS date,h.actual_production AS qty,h.product_code AS code FROM saba_sepidar_order_header_v1 h JOIN saba_sepidar_order_import_v1 i ON h.import_sha=i.source_sha AND i.status='active' WHERE h.workshop=? AND i.source_as_of<=? AND h.actual_production>0 AND (substr(h.order_date,1,7)=?"+extra+")").bind(shop,today,month,...ids).all()).results
  for(const r of orders){const x=overrides.get(r.id),date=x&&x.registeredDate===r.date&&x.qty===r.qty&&x.code===r.code?x.paperDate:r.date;if(solar(date)===date&&date.startsWith(month+'/')&&date<=today)dates.add(date)}
 }catch{partial=true}
 try{
  const blocked=names.has('saba_report_owner_state_v1')?new Set((await db.prepare("SELECT record_key FROM saba_report_owner_state_v1 WHERE shop=? AND state<>'active'").bind(shop).all()).results.map(r=>r.record_key)):new Set()
  const current=await receivedWorkshopReports(db,names,month,shop,today)
  partial||=current.invalid||current.truncated
  for(const r of current.reports??[]){const key=reportOwnerKey({source:r.source,id:r.recordId,shop,date:r.date});if(!blocked.has(key)&&['approved','registered','pending'].includes(r.status)&&solar(r.date)===r.date&&r.date.startsWith(month+'/')&&r.date<=today&&r.rows?.some(x=>Number.isFinite(x.quantity)&&x.quantity>0))dates.add(r.date)}
 }catch{partial=true}
 return {month,shop,dates:[...dates].sort(),partial}
})
