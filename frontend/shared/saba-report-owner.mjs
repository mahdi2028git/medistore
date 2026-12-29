import {solar,tehranToday,digits} from './saba-survey.mjs'
import {readNativeReport,verifyNativeForApproval} from './saba-operator-report-review.mjs'
import {parseOperatorReport} from './saba-operator-report.mjs'
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v)
const keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===k.slice().sort().join('|')
const sourceNames=['paper','inbox','website','google']
const validDate=(v,today)=>typeof v==='string'&&solar(v)===v&&v<=today
const validText=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n
export function reportOwnerKey(r){
 if(!r||!sourceNames.includes(r.source)||typeof r.id!=='string'||r.id.length>200)return null
 if(r.source==='paper')return /^[a-f0-9]{64}:\d{1,5}$/.test(r.id)?'paper:'+r.id:null
 if(r.source==='inbox'&&uuid(r.id))return 'inbox:'+r.id
 if(!['1','2'].includes(r.shop)||typeof r.date!=='string'||solar(r.date)!==r.date)return null
 return JSON.stringify([r.source,r.shop,r.date,r.id])
}
export function ownerActionMode(report,action){
 if(!['edit','void','delete'].includes(action))return null
 if(report.source==='paper')return 'direct'
 if(report.native===true&&report.source==='inbox'&&(report.status==='pending'||['void','delete'].includes(action)&&report.status==='rejected'))return action==='edit'&&report.directEdit===false?'proposal':'direct'
 return 'proposal'
}
export function parseOwnerAction(b,today=tehranToday()){
 if(!keys(b,['source','id','shop','date','action','revision','fingerprint','reason','confirmed','changes'])||!reportOwnerKey(b)||!['edit','void','delete'].includes(b.action)||!Number.isSafeInteger(b.revision)||b.revision<0||typeof b.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(b.fingerprint)||typeof b.reason!=='string'||b.reason.trim().length<3||b.reason.length>500||b.confirmed!==true||!(b.shop===null&&b.source==='paper'||['1','2'].includes(b.shop))||!(b.date===null&&b.source==='paper'||validDate(b.date,today)))return null
 if(b.action==='edit'&&!keys(b.changes,['date','rows'])||b.action!=='edit'&&b.changes!==null)return null
 return {...b,reason:b.reason.trim()}
}
const numeric=(v,integer,positive=false)=>{
 if(v===null||v==='')return positive?undefined:null
 const s=typeof v==='number'?String(v):typeof v==='string'?digits(v).replace(/٫/g,'.').trim():''
 if(!(integer?/^\d+$/.test(s):/^\d+(?:\.\d{1,6})?$/.test(s)))return undefined
 const n=Number(s);return Number.isFinite(n)&&n<=(integer?1000000:10000000)&&(!positive||n>0)?n:undefined
}
const whole=unit=>/^(عدد|ست|قطعه|جفت|طاقه|بسته|کارتن)$/.test(unit??'')
const same=(a,b)=>a===b
function editedValue(value,before,unit,positive=false){
 if(same(value,before))return before
 return numeric(value,whole(unit),positive)
}
// Only fields explicitly requested are editable. IDs, stage, scope and units
// are retained from source. Unknown raw values survive unchanged.
export function editReportProjection(report,changes,today=tehranToday()){
 if(!changes||!Array.isArray(changes.rows)||changes.rows.length!==report.rows.length||changes.rows.length>40)return null
 const originalDate=report.precision==='day'||report.source!=='paper'?report.date:null
 let date=originalDate,precision=report.precision??'day'
 if(changes.date!==originalDate){
  if(report.source!=='paper'||!validDate(changes.date,today))return null
  date=changes.date;precision='day'
 }
 const rows=[]
 for(let i=0;i<report.rows.length;i++){
  const old=report.rows[i],edit=changes.rows[i]
  if(!keys(edit,['name','quantity','materials'])||!Array.isArray(edit.materials)||edit.materials.length!==(old.materials??[]).length||edit.materials.length>72)return null
  if(edit.name!==old.name&&(report.source!=='paper'||!validText(edit.name,250)))return null
  const quantity=editedValue(edit.quantity,old.quantity,old.unit,true);if(quantity===undefined)return null
  const materials=[]
  for(let j=0;j<edit.materials.length;j++){
   const prior=old.materials[j],m=edit.materials[j]
   if(!keys(m,['net','waste']))return null
   const net=editedValue(m.net,prior.net,prior.unit),waste=editedValue(m.waste,prior.waste,prior.unit)
   if(net===undefined||waste===undefined)return null
   materials.push({...prior,net,waste})
  }
  rows.push({...old,name:edit.name,quantity,materials})
 }
 return {...report,date:precision==='day'?date:report.date,month:precision==='day'?date.slice(0,7):report.month,precision,rows}
}
export function pendingNativeEdit(raw,projection,snapshot,today=tehranToday()){
 if(raw?.status!=='pending'||!verifyNativeForApproval(raw,snapshot,today))return null
 const p=readNativeReport(raw,today);if(!p||projection.date!==p.date||projection.rows.length!==p.rows.length)return null
 const rows=p.rows.map((r,i)=>{
  const desired=projection.rows[i],m=desired.materials??[],form=r.materials.length,extra=r.consumables?.length??0
  if(m.length!==form+extra)return null
  return {station:r.station,stage:r.station==='41'?(r.stage==='cut'?'cut':'pack'):'',productCode:r.productCode,quantity:desired.quantity,formulaKey:r.formula?.key??'',materials:r.materials.map((x,j)=>({code:x.code,net:m[j].net,waste:m[j].waste})),...(extra?{consumables:r.consumables.map((x,j)=>({code:x.code,net:m[form+j].net,waste:m[form+j].waste}))}:{}),cutLengthMeters:r.stage==='cut'?r.cutLengthMeters:null,cutLengths:r.stage==='cut'?r.cutLengths:null,cutUnknownNetMeters:r.stage==='cut'&&!r.formula?r.netFabricMeters??null:null,cutUnknownWasteMeters:r.stage==='cut'&&!r.formula?r.wasteMeters??null:null,...(Object.hasOwn(r,'rollCount')?{rollCount:r.rollCount,rollLengthMeters:r.rollLengthMeters}:{})}
 })
 if(rows.some(r=>!r))return null
 const parsed=parseOperatorReport({id:raw.request_id,date:p.date,shop:String(p.shop),power:p.power,rows},{today:p.date,allowed:[String(p.shop)],snapshot,closed:[],reviewStored:true})
 if(!parsed)return null
 const {id,...report}=parsed
 return JSON.stringify({...report,submittedBy:p.submittedBy,submittedVia:p.submittedVia,submitterScope:p.submitterScope})
}
export const ownerStateTable='saba_report_owner_state_v1'
export const ownerAuditTable='saba_report_owner_audit_v1'
export const ownerStateSchema="CREATE TABLE IF NOT EXISTS "+ownerStateTable+" (record_key TEXT PRIMARY KEY,revision INTEGER NOT NULL,source TEXT NOT NULL,report_id TEXT NOT NULL,shop TEXT,source_date TEXT,source_fingerprint TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('active','voided','deleted')),last_action TEXT NOT NULL,display_payload TEXT,proposal_payload TEXT,updated_at INTEGER NOT NULL,reason TEXT NOT NULL)"
export const ownerAuditSchema="CREATE TABLE IF NOT EXISTS "+ownerAuditTable+" (mutation_id TEXT PRIMARY KEY,record_key TEXT NOT NULL,revision INTEGER NOT NULL,action TEXT NOT NULL,mode TEXT NOT NULL,before_source TEXT NOT NULL,after_source TEXT,previous_state TEXT,new_state TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,created INTEGER NOT NULL,UNIQUE(record_key,revision))"
export const ownerRevisionGuard="COALESCE((SELECT revision FROM "+ownerStateTable+" WHERE record_key=?),0)=?"
export const ownerAuditInsertBase="INSERT INTO "+ownerAuditTable+"(mutation_id,record_key,revision,action,mode,before_source,after_source,previous_state,new_state,reason,actor,created) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE "+ownerRevisionGuard
export const ownerStateApplySql="INSERT INTO "+ownerStateTable+"(record_key,revision,source,report_id,shop,source_date,source_fingerprint,state,last_action,display_payload,proposal_payload,updated_at,reason) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM "+ownerAuditTable+" WHERE mutation_id=? AND record_key=? AND revision=?) ON CONFLICT(record_key) DO UPDATE SET revision=excluded.revision,source_fingerprint=excluded.source_fingerprint,state=excluded.state,last_action=excluded.last_action,display_payload=excluded.display_payload,proposal_payload=excluded.proposal_payload,updated_at=excluded.updated_at,reason=excluded.reason WHERE "+ownerStateTable+".revision=?"
export function historyOwnerProjection(reports,states,scope,filter='visible'){
 const map=new Map(states.map(r=>[r.record_key,r])),out=[],seen=new Set()
 for(const r of reports){
  if(!scope.admin&&!scope.allowed.includes(r.shop))continue
  const key=reportOwnerKey(r),state=map.get(key);if(key)seen.add(key)
  const status=state?.state??'active'
  if(status!=='active'&&!scope.admin)continue
  if(filter==='deleted'?status!=='deleted':filter==='voided'?status!=='voided':status==='deleted')continue
  let effective=r
  if(state?.display_payload&&r.source==='paper')try{const d=JSON.parse(state.display_payload);effective={...r,date:d.date,month:d.month,precision:d.precision,sepidarStatus:'review',dailyConfirmed:false,rows:d.rows.map(x=>({...x,sepidarStatus:'review',dailyConfirmed:false}))}}catch{}
  out.push({...effective,...(status==='voided'||status==='deleted'?{status}:{}),canOwnerModify:scope.admin===true&&status==='active'&&!!key,ownerRevision:scope.admin===true?(state?.revision??0):undefined,ownerCorrection:scope.admin===true&&!!state?.proposal_payload,canApprove:status==='active'&&r.canApprove,canVoid:false})
 }
 // Voided/deleted native reports are no longer in the operational projection;
 // the owner alone can view their preserved non-operational display snapshot.
 if(scope.admin&&(filter==='voided'||filter==='deleted'||filter==='visible'))for(const state of states){
  if(seen.has(state.record_key)||state.state==='active'||(filter==='deleted'?state.state!=='deleted':state.state!=='voided')||!state.display_payload)continue
  try{const r=JSON.parse(state.display_payload);out.push({...r,status:state.state,canOwnerModify:false,canApprove:false,canVoid:false,ownerRevision:state.revision})}catch{}
 }
 return out
}
