import {readNativeReport,nativeReviewStatus,nativeActualRow} from '../../shared/saba-operator-report-review.mjs'
import {solar,tehranToday} from '../../shared/saba-survey.mjs'
const safeCount=v=>Number.isSafeInteger(v)&&v>=0?v:null
const safeMeters=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null
const safeText=(v,max=160)=>typeof v==='string'?v.slice(0,max):''
const parse=v=>{try{const x=JSON.parse(v);return x&&typeof x==='object'&&!Array.isArray(x)?x:null}catch{return null}}
const dateOK=(date,month,today)=>typeof date==='string'&&solar(date)===date&&(month===null?date<=today:date.slice(0,7)===month)
const status=v=>['pending','approved','rejected'].includes(v)?v:'unknown'
const rowOf=(p,qty)=>({code:safeText(p.productCode??p.code,32),name:safeText(p.productName),station:safeText(p.station,16),unit:safeText(p.unit,16),quantity:safeCount(qty),netMeters:safeMeters(p.netFabricMeters),wasteMeters:safeMeters(p.wasteMeters),cutLengthMeters:safeMeters(p.cutLengthMeters),cutLengths:safeCount(p.cutLengths),rollCount:safeCount(p.rollCount)})
const reference=(date,p)=>[date,p.workshop,p.station,p.productCode,p.unit,p.reportReference].join('|')
export async function receivedWorkshopReports(db,names,month,workshop,today=tehranToday(),day=null){
 if(day!==null&&(solar(day)!==day||day.slice(0,7)!==month||day>today))throw Error('Invalid report date')
 const reports=[];let truncated=false,invalid=false
 const dateFilter=field=>day!==null?' AND '+field+'=?':month===null?' AND '+field+'<=?':' AND substr('+field+',1,7)=?'
 const dateArg=day??(month===null?today:month)
 const safeLimit=list=>{if(list.length>1000)truncated=true;return list.slice(0,1000)}
 if(names.has('saba_cutting_daily')){
  const {results}=await db.prepare("SELECT rowid AS stable_id,day AS date,payload,created_at AS received FROM saba_cutting_daily WHERE json_valid(payload) AND CAST(json_extract(payload,'$.workshop') AS TEXT)=?"+dateFilter('day')+" ORDER BY day DESC,created_at DESC LIMIT 1001").bind(workshop,dateArg).all()
  const records=[]
  for(const raw of safeLimit(results)){const p=parse(raw.payload);if(!p||String(p.workshop)!==workshop||!dateOK(raw.date,month,today)||!['packing-report','packing-approval','handoff'].includes(p.recordType)){invalid=true;continue}records.push({date:raw.date,received:raw.received,recordId:String(raw.stable_id),p})}
  const approvals=new Map(),reportsByRef=new Map()
  for(const r of records){if(!r.p.reportReference)continue;const key=reference(r.date,r.p);if(r.p.recordType==='packing-approval')approvals.set(key,r);if(r.p.recordType==='packing-report')reportsByRef.set(key,r)}
  const matches=(a,b)=>a&&b&&safeCount(a.p.approvedCount)!==null&&safeCount(a.p.approvedCount)===safeCount(b.p.packedQuantity)
  for(const r of records){
   const p=r.p,key=p.reportReference?reference(r.date,p):null
   if(p.recordType==='packing-approval'&&key&&matches(r,reportsByRef.get(key)))continue
   const linked=p.recordType==='packing-report'&&key&&matches(approvals.get(key),r)
   const kind=p.recordType==='handoff'?'stage':'packing'
   const state=p.recordType==='handoff'?'registered':p.recordType==='packing-approval'||linked?'approved':'pending'
   const qty=p.recordType==='packing-approval'?p.approvedCount:p.recordType==='packing-report'?p.packedQuantity:p.deliveredCount
   reports.push({recordId:r.recordId,date:r.date,source:'website',kind,status:state,received:r.received,rows:[rowOf(p,qty)]})
  }
 }
 if(names.has('saba_daily_inbox')){
  const audit=names.has('saba_operator_report_review_audit')
  const fields=audit?',a.decision AS audited_decision,a.reviewed,a.reviewer_kind':',NULL AS audited_decision,NULL AS reviewed,NULL AS reviewer_kind'
  const sql="SELECT i.rowid AS stable_id,i.request_id,i.received,i.status,i.payload"+fields+" FROM saba_daily_inbox i "+(audit?'LEFT JOIN saba_operator_report_review_audit a ON a.request_id=i.request_id AND a.original_payload=i.payload ':'')+"WHERE json_valid(i.payload) AND CAST(json_extract(i.payload,'$.shop') AS TEXT)=?"+dateFilter("json_extract(i.payload,'$.date')")+" ORDER BY i.received DESC LIMIT 1001"
  const {results}=await db.prepare(sql).bind(workshop,dateArg).all()
  for(const raw of safeLimit(results)){const p=parse(raw.payload);if(!p||String(p.shop)!==workshop||!dateOK(p.date,month,today)||!Array.isArray(p.rows)||!p.rows.length){invalid=true;continue}
   if(p.version==='internal-report-v1'){
    // Voided native reports retain their original payload and audit, but never project to production.
    if(raw.status==='voided')continue
    const native=readNativeReport(raw,today);if(!native){invalid=true;continue}
    const rows=native.rows.map((r,i)=>nativeActualRow(r,raw.request_id,i));if(rows.some(r=>!r)){invalid=true;continue}
    const reviewed=nativeReviewStatus(raw);if(reviewed==='unknown')invalid=true
    reports.push({recordId:raw.request_id,date:native.date,source:'inbox',native:true,unverifiedForm:native.submittedVia==='public-form',kind:'survey',status:reviewed,received:raw.received,shift:safeText(native.shift,16),rows})
    continue
   }
   const rows=p.rows.slice(0,12).filter(x=>x&&typeof x==='object').map(x=>({...rowOf(x,x.good),wasteQuantity:safeCount(x.waste),reworkQuantity:safeCount(x.rework)}))
   reports.push({recordId:String(raw.stable_id),date:p.date,source:'inbox',kind:'survey',status:status(raw.status),received:raw.received,shift:safeText(p.shift,16),rows})
  }
 }
 if(names.has('saba_google_approved')){
  const {results}=await db.prepare("SELECT rowid AS stable_id,report_date AS date,shop,product_code,unit,approved,received,payload FROM saba_google_approved WHERE shop=?"+dateFilter('report_date')+" ORDER BY report_date DESC,received DESC LIMIT 1001").bind(Number(workshop),dateArg).all()
  const groups=new Map()
  for(const raw of safeLimit(results)){const p=parse(raw.payload);if(!p||String(raw.shop)!==workshop||!dateOK(raw.date,month,today)||p.date!==raw.date||String(p.shop)!==workshop||p.productCode!==raw.product_code||p.unit!==raw.unit||p.approved!==raw.approved||safeCount(raw.approved)===null||typeof p.reportId!=='string'){invalid=true;continue}
   const key=raw.date+'|'+p.reportId
   if(!groups.has(key))groups.set(key,{recordId:p.reportId,date:raw.date,source:'google',kind:'packing',status:'approved',received:raw.received,rows:[]})
   groups.get(key).rows.push({...rowOf(p,raw.approved),recordId:typeof p.rowId==='string'?p.reportId+':'+p.rowId:String(raw.stable_id)})
  }
  reports.push(...groups.values())
 }
 reports.sort((a,b)=>b.date.localeCompare(a.date)||String(b.received??'').localeCompare(String(a.received??'')))
 return {reports,truncated,invalid}
}
