import {solar,tehranToday} from './saba-survey.mjs'
import {readNativeReport,nativeReviewStatus} from './saba-operator-report-review.mjs'
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v)
export const voidAuditSchema="CREATE TABLE IF NOT EXISTS saba_operator_report_void_audit_v1 (request_id TEXT PRIMARY KEY,original_status TEXT NOT NULL CHECK(original_status IN ('pending','rejected')),original_payload TEXT NOT NULL,reason TEXT NOT NULL,voided INTEGER NOT NULL,actor TEXT NOT NULL)"
export const voidInsertSql="INSERT INTO saba_operator_report_void_audit_v1(request_id,original_status,original_payload,reason,voided,actor) SELECT request_id,status,payload,?,?,? FROM saba_daily_inbox WHERE request_id=? AND status=? AND status IN ('pending','rejected') AND payload=? AND json_valid(payload) AND json_extract(payload,'$.version')='internal-report-v1' ON CONFLICT(request_id) DO NOTHING"
export const voidUpdateSql="UPDATE saba_daily_inbox SET status='voided' WHERE request_id=? AND status=? AND status IN ('pending','rejected') AND payload=? AND EXISTS (SELECT 1 FROM saba_operator_report_void_audit_v1 a WHERE a.request_id=saba_daily_inbox.request_id AND a.original_payload=saba_daily_inbox.payload AND a.original_status=saba_daily_inbox.status AND a.reason=?)"
export const voidLookupSql="SELECT i.request_id,i.received,i.status,i.payload,a.original_status,a.reason AS void_reason,a.voided FROM saba_daily_inbox i LEFT JOIN saba_operator_report_void_audit_v1 a ON a.request_id=i.request_id AND a.original_payload=i.payload WHERE i.request_id=?"
export function parseVoid(body,today=tehranToday()){
 if(!body||Object.keys(body).sort().join(',')!=='confirmed,date,id,reason,shop'||!uuid(body.id)||!['1','2'].includes(body.shop)||typeof body.date!=='string'||solar(body.date)!==body.date||body.date>today||typeof body.reason!=='string'||body.confirmed!==true)return null
 const reason=body.reason.trim();return reason.length>=3&&reason.length<=500?{...body,reason}:null
}
export function canVoid(scope,report){return scope?.manager===true&&report?.native===true&&['pending','rejected'].includes(report.status)}
export function validVoid(raw,decision,today){
 const p=readNativeReport(raw,today);return !!p&&p.date===decision.date&&String(p.shop)===decision.shop
}
export function voidReplay(raw,decision){return raw?.status==='voided'&&['pending','rejected'].includes(raw.original_status)&&raw.void_reason===decision.reason&&Number.isSafeInteger(raw.voided)&&raw.voided>0}
export function pendingVoidStatus(raw){return nativeReviewStatus(raw)}
