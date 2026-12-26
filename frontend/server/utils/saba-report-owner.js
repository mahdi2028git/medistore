import {paperHistoryProjection} from '../../shared/saba-paper-history.mjs'
import {receivedWorkshopReports} from './saba-received-reports.js'
import {readNativeReport,nativeReportForReview,reviewLookupSql,verifyNativeForApproval} from '../../shared/saba-operator-report-review.mjs'
import {reportOwnerKey,ownerStateTable,ownerAuditTable,ownerStateSchema,ownerAuditSchema,ownerAuditInsertBase,ownerStateApplySql,ownerActionMode,editReportProjection,pendingNativeEdit} from '../../shared/saba-report-owner.mjs'
import {readOperatorBom} from './saba-operator-bom.js'
const exists=async(db,name)=>!!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(name).first()
export async function readReportOwnerStates(db,scope){
 if(!await exists(db,ownerStateTable))return []
 const shops=scope.allowed??[]
 if(!shops.length)return []
 const sql="SELECT * FROM "+ownerStateTable+" WHERE "+(scope.admin?"1=1":"shop IN ("+shops.map(()=>'?').join(',')+")")+" ORDER BY updated_at DESC LIMIT 2001"
 const rows=(await db.prepare(sql).bind(...(scope.admin?[]:shops)).all()).results
 if(rows.length>2000)throw Error('Owner report archive needs paging')
 return rows
}
async function readState(db,key){return await exists(db,ownerStateTable)?await db.prepare("SELECT * FROM "+ownerStateTable+" WHERE record_key=?").bind(key).first():null}
const sanitizeReport=r=>({source:r.source,id:r.id,shop:r.shop,date:r.date,month:r.month??r.date?.slice(0,7)??null,precision:r.precision??'day',status:r.status,native:r.native===true,received:r.received??null,rows:r.rows.map(x=>({code:x.code??null,name:x.name??null,quantity:x.quantity??null,unit:x.unit??null,station:x.station??null,stage:x.stage??r.stage??null,rollCount:x.rollCount??null,rollLengthMeters:x.rollLengthMeters??null,materials:(x.materials??[]).map(m=>({code:m.code??null,name:m.name??null,unit:m.unit??null,net:m.net??null,waste:m.waste??null}))})),productionEffect:r.source==='paper'?false:undefined})
const fingerprint=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('')
async function findSource(db,ref,scope,today){
 const key=reportOwnerKey(ref);if(!key)return null
 if(ref.source==='paper'){
  const [hash,page]=ref.id.split(':'),hasBucket=await exists(db,'saba_paper_date_interpretations_v1')
  if(!await exists(db,'saba_paper_report_inbox_v1'))return null
  const raw=await db.prepare("SELECT i.source_sha,i.page,i.source_name,i.status,i.original_payload,i.checked_payload,"+(hasBucket?"b.bucket_date,b.precision":"NULL AS bucket_date,NULL AS precision")+" FROM saba_paper_report_inbox_v1 i"+(hasBucket?" LEFT JOIN saba_paper_date_interpretations_v1 b ON b.source_sha=i.source_sha AND b.page=i.page":"")+" WHERE i.source_sha=? AND i.page=?").bind(hash,Number(page)).first()
  if(!raw)return null
  const report=paperHistoryProjection([raw],scope).reports[0]
  if(!report)return null
  return {key,report:sanitizeReport(report),raw,sourceBytes:JSON.stringify({original:raw.original_payload,checked:raw.checked_payload,status:raw.status,bucket:raw.bucket_date})}
 }
 if(ref.source==='inbox'&&key.startsWith('inbox:')){
  if(!await exists(db,'saba_daily_inbox'))return null
  const raw=await db.prepare(await exists(db,'saba_operator_report_review_audit')?reviewLookupSql:"SELECT request_id,received,status,payload,NULL AS audited_decision,NULL AS reviewed_reason,NULL AS reviewed,NULL AS reviewer_kind FROM saba_daily_inbox WHERE request_id=?").bind(ref.id).first()
  const p=readNativeReport(raw,today),review=nativeReportForReview(raw,today)
  if(!p||!review||String(p.shop)!==ref.shop||p.date!==ref.date)return null
  const report=sanitizeReport({...review,source:'inbox',native:true,rows:review.rows.map(r=>({...r,materials:[...r.materials,...r.consumables]}))})
  return {key,report,raw,sourceBytes:JSON.stringify({payload:raw.payload,status:raw.status})}
 }
 if(!['1','2'].includes(ref.shop)||!scope.allowed.includes(ref.shop)||!ref.date)return null
 const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_cutting_daily','saba_daily_inbox','saba_google_approved','saba_operator_report_review_audit')").all()).results.map(r=>r.name))
 const result=await receivedWorkshopReports(db,names,ref.date.slice(0,7),ref.shop,today)
 const matches=result.reports.filter(r=>r.source===ref.source&&r.recordId===ref.id&&r.date===ref.date)
 if(matches.length!==1)return null
 const report=sanitizeReport({...matches[0],id:ref.id,shop:ref.shop})
 return {key,report,raw:null,sourceBytes:JSON.stringify(report)}
}
export async function ownerReportDetail(db,ref,scope,today){
 const source=await findSource(db,ref,scope,today);if(!source)return null
 const state=await readState(db,source.key),digest=await fingerprint(source.sourceBytes)
 if(state&&state.source_fingerprint!==digest&&source.report.source==='paper')return {conflict:true}
 let snapshot=null
 if(source.report.native&&source.report.status==='pending'){try{snapshot=await readOperatorBom(db)}catch{};source.report.directEdit=!!snapshot&&verifyNativeForApproval(source.raw,snapshot,today)}
 let report=source.report
 if(state?.display_payload&&report.source==='paper')try{const d=JSON.parse(state.display_payload);report={...report,date:d.date,month:d.month,precision:d.precision,rows:d.rows}}catch{return {conflict:true}}
 if(report.shop!==ref.shop||report.date!==ref.date)return null
 return {source,report,state,fingerprint:digest,snapshot}
}
export function ownerDetailResponse(d){
 return {report:d.report,revision:d.state?.revision??0,fingerprint:d.fingerprint,state:d.state?.state??'active',correctionPending:!!d.state?.proposal_payload,actions:Object.fromEntries(['edit','void','delete'].map(a=>[a,ownerActionMode(d.source.report,a)]))}
}
export async function mutateOwnerReport(db,d,input,actor,today){
 const {source,report,state}=d
 if((state?.state??'active')!=='active'||input.revision!==(state?.revision??0)||input.fingerprint!==d.fingerprint)return null
 let mode=ownerActionMode(source.report,input.action),edited=null,newRaw=null,newStatus=null
 if(input.action==='edit'){
  edited=editReportProjection(report,input.changes,today);if(!edited)return {invalid:true}
  if(mode==='direct'&&source.report.native){
   try{newRaw=pendingNativeEdit(source.raw,edited,d.snapshot,today)}catch{}
   if(!newRaw)return {cannotEdit:true}
  }
 }
 if(mode==='direct'&&source.report.native&&input.action!=='edit')newStatus='voided'
 const finalState=mode==='direct'&&input.action!=='edit'?(input.action==='void'?'voided':'deleted'):'active'
 const nextRevision=(state?.revision??0)+1,now=Math.floor(Date.now()/1000),mutationId=crypto.randomUUID()
 const display=mode==='direct'?(source.report.source==='paper'?(edited??report):finalState!=='active'?report:null):null
 const proposal=mode==='proposal'?JSON.stringify({action:input.action,edited,reason:input.reason}):null
 const nextSourceBytes=source.report.native&&mode==='direct'?JSON.stringify({payload:newRaw??source.raw.payload,status:newStatus??source.raw.status}):source.sourceBytes
 const nextDigest=await fingerprint(nextSourceBytes),displayJson=display?JSON.stringify(display):state?.display_payload??null
 await db.batch([db.prepare(ownerStateSchema),db.prepare(ownerAuditSchema)])
 let guard='',args=[]
 if(source.report.source==='paper'){
  guard=" AND EXISTS(SELECT 1 FROM saba_paper_report_inbox_v1 WHERE source_sha=? AND page=? AND original_payload=? AND checked_payload IS ? AND status=?)"
  args=[source.raw.source_sha,source.raw.page,source.raw.original_payload,source.raw.checked_payload,source.raw.status]
 }else if(source.report.native){
  guard=" AND EXISTS(SELECT 1 FROM saba_daily_inbox WHERE request_id=? AND payload=? AND status=?)"
  args=[source.raw.request_id,source.raw.payload,source.raw.status]
 }
 const priorState=state?JSON.stringify(state):null
 const audit=db.prepare(ownerAuditInsertBase+guard).bind(mutationId,source.key,nextRevision,input.action,mode,source.sourceBytes,newRaw?JSON.stringify({payload:newRaw,status:source.raw.status}):edited?JSON.stringify(edited):null,priorState,finalState,input.reason,actor,now,source.key,input.revision,...args)
 const apply=db.prepare(ownerStateApplySql).bind(source.key,nextRevision,report.source,report.id,report.shop,report.date,nextDigest,finalState,input.action,displayJson,proposal,now,input.reason,mutationId,source.key,nextRevision,input.revision)
 const statements=[audit,apply]
 if(source.report.native&&mode==='direct')statements.push(db.prepare("UPDATE saba_daily_inbox SET payload=?,status=? WHERE request_id=? AND payload=? AND status=? AND EXISTS(SELECT 1 FROM "+ownerAuditTable+" WHERE mutation_id=? AND record_key=? AND revision=?)").bind(newRaw??source.raw.payload,newStatus??source.raw.status,source.raw.request_id,source.raw.payload,source.raw.status,mutationId,source.key,nextRevision))
 const result=await db.batch(statements)
 if(result.some(r=>r?.meta?.changes!==1))return null
 return {ok:true,mode,status:finalState,revision:nextRevision,productionEffect:false}
}
