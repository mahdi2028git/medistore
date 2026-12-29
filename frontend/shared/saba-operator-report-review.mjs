import {solar,tehranToday} from './saba-survey.mjs'
import {parseOperatorReport,reportVersion} from './saba-operator-report.mjs'
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v)
const knownStage=(station,stage)=>stage==='cut'?['11','21','31','41'].includes(station):stage==='pack'?['13','13-W2','22','33','41'].includes(station):stage==='work'?['12','13','13-W2','32','33'].includes(station):false
const qty=v=>Number.isSafeInteger(v)&&v>0&&v<=1000000
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))
const parse=v=>{try{return JSON.parse(v)}catch{return null}}
export const reviewAuditTable='saba_operator_report_review_audit'
export const reviewAuditSchema="CREATE TABLE IF NOT EXISTS saba_operator_report_review_audit (request_id TEXT PRIMARY KEY,decision TEXT NOT NULL CHECK(decision IN ('approved','rejected')),reviewed INTEGER NOT NULL,reviewer_kind TEXT NOT NULL,reason TEXT NOT NULL,original_payload TEXT NOT NULL)"
export const reviewInsertSql="INSERT INTO saba_operator_report_review_audit(request_id,decision,reviewed,reviewer_kind,reason,original_payload) SELECT request_id,?,?,'catalog-admin',?,payload FROM saba_daily_inbox WHERE request_id=? AND status='pending' AND payload=? AND json_valid(payload) AND json_extract(payload,'$.version')=? ON CONFLICT(request_id) DO NOTHING"
export const reviewInsertWithActorSql=reviewInsertSql.replace("'catalog-admin'",'?')
export const reviewUpdateSql="UPDATE saba_daily_inbox SET status=? WHERE request_id=? AND status='pending' AND payload=? AND EXISTS (SELECT 1 FROM saba_operator_report_review_audit a WHERE a.request_id=saba_daily_inbox.request_id AND a.decision=? AND a.reason=? AND a.original_payload=saba_daily_inbox.payload)"
export const reviewLookupSql="SELECT i.request_id,i.received,i.status,i.payload,a.decision AS audited_decision,a.reason AS reviewed_reason,a.reviewed,a.reviewer_kind FROM saba_daily_inbox i LEFT JOIN saba_operator_report_review_audit a ON a.request_id=i.request_id AND a.original_payload=i.payload WHERE i.request_id=?"
export function parseReviewDecision(body,today=tehranToday()){
 if(!exact(body,['id','date','shop','decision','reason','confirmed'])||!uuid(body.id)||typeof body.date!=='string'||solar(body.date)!==body.date||body.date>today||!['1','2'].includes(body.shop)||!['approved','rejected'].includes(body.decision)||body.confirmed!==true||typeof body.reason!=='string')return null
 const reason=body.reason.trim();if(reason.length>500||body.decision==='rejected'&&reason.length<3)return null
 return {...body,reason}
}
export function readNativeReport(raw,today=tehranToday()){
 if(!uuid(raw?.request_id)||typeof raw.payload!=='string')return null
 const p=parse(raw.payload)
 if(!p||p.version!==reportVersion||typeof p.date!=='string'||solar(p.date)!==p.date||p.date>today||![1,2].includes(p.shop)||!Array.isArray(p.rows)||!p.rows.length||p.rows.length>12||!/^([a-f0-9]{64})$/.test(p.formulaSource??''))return null
 if(p.submittedVia==='account'){if(!Number.isSafeInteger(p.submittedBy)||p.submittedBy<=0||p.submitterScope!=='account-'+p.submittedBy)return null}
 else if(p.submittedVia==='workshop-link'){if(p.submittedBy!==null||p.submitterScope!=='workshop-link-'+p.shop)return null}
 else if(p.submittedVia==='manager-paper'){if(p.submittedBy===null?p.submitterScope!=='manager-paper-admin':!Number.isSafeInteger(p.submittedBy)||p.submittedBy<=0||p.submitterScope!=='manager-paper-'+p.submittedBy)return null}
 else if(p.submittedVia==='public-form'){if(p.submittedBy!==null||p.submitterScope!=='public-workshop-'+p.shop)return null}
 else return null
 const seen=new Set()
 for(const r of p.rows){if(!r||!/^\d{7}$/.test(r.productCode??'')||typeof r.productName!=='string'||!r.productName.trim()||r.productName.length>250||!qty(r.good)||!['عدد','ست'].includes(r.unit)||!knownStage(r.station,r.stage)||!Array.isArray(r.materials)||r.materials.length>60||r.consumables!==undefined&&(!Array.isArray(r.consumables)||r.consumables.length>12))return null;const k=[r.station,r.stage,r.productCode].join('|');if(seen.has(k))return null;seen.add(k)}
 return p
}
export function nativeReviewStatus(raw){
 if(!raw)return 'unknown'
 if(raw.status==='pending')return 'pending'
 if(['approved','rejected'].includes(raw.status)&&raw.audited_decision===raw.status&&Number.isSafeInteger(raw.reviewed)&&raw.reviewed>0&&(raw.reviewer_kind==='catalog-admin'||/^planning-manager-[1-9]\d*$/.test(raw.reviewer_kind??'')))return raw.status
 return 'unknown'
}
export function verifyNativeForApproval(raw,snapshot,today=tehranToday()){
 const p=readNativeReport(raw,today);if(!p||snapshot?.sourceSha256!==p.formulaSource)return false
 const rows=p.rows.map(r=>({station:r.station,stage:r.station==='41'?(r.stage==='cut'?'cut':'pack'):'',productCode:r.productCode,quantity:r.good,formulaKey:r.formula?.key??'',materials:r.materials.map(m=>({code:m.code,net:m.net,waste:m.waste})),...(r.consumables?.length?{consumables:r.consumables.map(m=>({code:m.code,net:m.net,waste:m.waste}))}:{}),cutLengthMeters:r.stage==='cut'?r.cutLengthMeters:null,cutLengths:r.stage==='cut'?r.cutLengths:null,cutUnknownNetMeters:r.stage==='cut'&&!r.formula?r.netFabricMeters??null:null,cutUnknownWasteMeters:r.stage==='cut'&&!r.formula?r.wasteMeters??null:null,...(Object.hasOwn(r,'rollCount')?{rollCount:r.rollCount,rollLengthMeters:r.rollLengthMeters}:{})}))
 // The original submission date is revalidated only for manager review, never a new backdated operator submission.
 const parsed=parseOperatorReport({id:raw.request_id,date:p.date,shop:String(p.shop),power:p.power,rows},{today:p.date,allowed:[String(p.shop)],snapshot,closed:[],reviewStored:true})
 if(!parsed)return false
 const {id,...report}=parsed
 return JSON.stringify({...report,submittedBy:p.submittedBy,submittedVia:p.submittedVia,submitterScope:p.submitterScope})===raw.payload
}
export function decisionReplay(raw,decision){return nativeReviewStatus(raw)===decision.decision&&raw.reviewed_reason===decision.reason}
export function nativeReportForReview(raw,today=tehranToday()){
 const p=readNativeReport(raw,today);if(!p)return null
 return {id:raw.request_id,date:p.date,shop:String(p.shop),status:nativeReviewStatus(raw),unverifiedForm:p.submittedVia==='public-form',received:raw.received,reviewed:raw.reviewed??null,reason:raw.reviewed_reason??null,power:p.power,formulaSource:p.formulaSource,rows:p.rows.map(r=>({station:r.station,stage:r.stage,code:r.productCode,name:r.productName,quantity:r.good,unit:r.unit,formula:r.formula,materials:r.materials,consumables:r.consumables??[],cutLengthMeters:r.cutLengthMeters??null,cutLengths:r.cutLengths??null,rollCount:r.rollCount??null,rollLengthMeters:r.rollLengthMeters??null,rollTotalMeters:r.rollTotalMeters??null,netMeters:r.netFabricMeters??null,wasteMeters:r.wasteMeters??null}))}
}
export function nativeActualRow(r,requestId,index){
 if(!r||!knownStage(r.station,r.stage)||!qty(r.good)||!uuid(requestId))return null
 return {recordId:requestId+':'+index,code:r.productCode,name:r.productName,station:r.station,stage:r.stage,unit:r.unit,quantity:r.good,netMeters:r.netFabricMeters??null,wasteMeters:r.wasteMeters??null,cutLengthMeters:r.cutLengthMeters??null,cutLengths:r.cutLengths??null,rollCount:r.rollCount??null,rollLengthMeters:r.rollLengthMeters??null,rollTotalMeters:r.rollTotalMeters??null}
}
