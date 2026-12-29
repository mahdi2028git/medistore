import {readPaperHistory} from './saba-paper-history.js'
import {receivedWorkshopReports} from './saba-received-reports.js'
import {readReportOwnerStates} from './saba-report-owner.js'
import {historyOwnerProjection,reportOwnerKey} from '../../shared/saba-report-owner.mjs'
import {registeredProductionUnion,registeredProductTotals} from '../../shared/saba-dashboard-production-union.mjs'

export async function readRegisteredDashboardProducts(db,scope,shop,today,month,receipts,receiptsTruncated=false){
 const tables=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_sepidar_order_header_v1','saba_sepidar_order_import_v1','saba_sepidar_daily_orders','saba_paper_report_inbox_v1','saba_paper_sepidar_match_v1','saba_report_owner_state_v1','saba_cutting_daily','saba_daily_inbox','saba_google_approved','saba_operator_report_review_audit')").all()).results.map(x=>x.name))
 let partial=receiptsTruncated,orders=[],overrides=[],paper=[],received=[],states=[]
 if(['saba_sepidar_order_header_v1','saba_sepidar_order_import_v1','saba_sepidar_daily_orders'].every(n=>tables.has(n))){
  try{
   const rows=(await db.prepare("SELECT d.workshop,d.fiscal_period,d.order_id,d.order_number,d.order_date,d.product_code,d.product_name,d.display_unit,d.center_code,d.final_equivalent,h.actual_production FROM saba_sepidar_daily_orders d JOIN saba_sepidar_order_header_v1 h ON h.order_id=d.order_id AND h.workshop=d.workshop AND h.order_date=d.order_date AND h.order_number=d.order_number AND h.product_code=d.product_code AND h.center_code=d.center_code AND h.display_unit=d.display_unit JOIN saba_sepidar_order_import_v1 i ON i.source_sha=h.import_sha AND i.status='active' AND i.source_as_of=d.source_as_of WHERE d.workshop=? AND d.order_date<=? AND i.source_as_of<=? ORDER BY d.order_date,d.order_id LIMIT 5001").bind(shop,today,today).all()).results
   if(rows.length>5000)partial=true;else orders=rows
  }catch{partial=true}
 }
 if(tables.has('saba_report_owner_state_v1'))try{states=(await readReportOwnerStates(db,scope)).filter(s=>s.shop===shop)}catch{partial=true}
 if(tables.has('saba_paper_sepidar_match_v1')&&tables.has('saba_paper_report_inbox_v1'))try{
  const owner=tables.has('saba_report_owner_state_v1'),join=owner?" LEFT JOIN saba_report_owner_state_v1 o ON o.record_key=('paper:'||p.source_sha||':'||p.page)":"",gate=owner?" AND COALESCE(o.state,'active')='active' AND o.display_payload IS NULL":""
  const rows=(await db.prepare("SELECT json_extract(j.value,'$.orderId') id,json_extract(j.value,'$.paperDate') paperDate,json_extract(j.value,'$.registeredDate') registeredDate,json_extract(j.value,'$.orderNumber') orderNumber,json_extract(j.value,'$.code') code,json_extract(j.value,'$.unit') unit,json_extract(j.value,'$.actual') actual FROM saba_paper_sepidar_match_v1 m JOIN saba_paper_report_inbox_v1 p USING(source_sha,page)"+join+",json_each(m.match_orders) j WHERE m.match_payload=COALESCE(p.checked_payload,p.original_payload) AND CAST(json_extract(m.match_payload,'$.shop') AS TEXT)=? AND json_extract(m.match_payload,'$.date')=json_extract(j.value,'$.paperDate')"+gate+" LIMIT 501").bind(shop).all()).results
  if(rows.length>500)partial=true;else overrides=rows
 }catch{partial=true}
 if(tables.has('saba_paper_report_inbox_v1'))try{
  const data=await readPaperHistory(db,scope,{workshop:shop});partial||=data.invalid||data.truncated
  paper=historyOwnerProjection(data.reports,states,scope,'visible').filter(r=>r.status==='checked')
 }catch{partial=true}
 try{
  const data=await receivedWorkshopReports(db,tables,null,shop,today);partial||=data.invalid||data.truncated
  const blocked=new Set(states.filter(s=>s.state!=='active').map(s=>s.record_key))
  received=(data.reports??[]).filter(r=>!blocked.has(reportOwnerKey({source:r.source,id:r.recordId,shop,date:r.date}))).map(r=>({...r,shop}))
 }catch{partial=true}
 const union=registeredProductionUnion({orders,receipts:receiptsTruncated?[]:receipts,paper,received,overrides,shop,today})
 const map=new Map();for(const r of union.rows){const key=[r.code,r.stage,r.unit].join('|'),g=map.get(key)??{code:r.code,stage:r.stage,unit:r.unit,days:[]};g.days.push({date:r.date,quantity:r.quantity});map.set(key,g)}
 return {ranges:[...map.values()],names:new Map(union.rows.map(r=>[r.code,r.name])),first:union.rows[0]?.date??null,last:union.rows.at(-1)?.date??null,monthly:registeredProductTotals(union.rows,month),overall:registeredProductTotals(union.rows),months:[...new Set(union.rows.map(r=>r.date.slice(0,7)))],partial:partial||union.partial}
}
