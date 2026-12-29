import {reviewAuditSchema} from '../../shared/saba-operator-report-review.mjs'

// Only final packing of gowns and gown sets. Sewing and cutting never reserve
// the same cut again. Product/ingredient identities come from the validated BOM.
const cutCode=c=>/^(20[1-9]|21[0-8]|250)\d{4}$/.test(c)
const gownCut=c=>/^204\d{4}$/.test(c)
const gownSet=r=>/^401\d{4}$/.test(r.productCode)&&/^ست\s+گان(?:\s|$)/.test(String(r.productName).normalize('NFKC').replace(/[\u200c\s]+/g,' ').trim())
export function finalGownRequirements(report){
 const required=new Map()
 for(const r of report.rows||[]){
  if(r.stage!=='pack'||!(/^301\d{4}$/.test(r.productCode)||gownSet(r)))continue
  const cuts=r.materials.filter(m=>cutCode(m.code))
  if(r.formula?.scope!=='whole-product'||!cuts.some(m=>gownCut(m.code)))return {error:'cut-model'}
  for(const m of cuts){
   if(m.unit!=='عدد'||!Number.isFinite(m.expected)||m.expected<=0)return {error:'cut-model'}
   if(!Number.isSafeInteger(m.net)||m.net<0||!Number.isSafeInteger(m.waste)||m.waste<0)return {error:'cut-quantity'}
   // Actual demand may exceed the formula, but never understate its minimum.
   const qty=Math.max(Math.ceil(m.expected),m.net)+m.waste
   const total=(required.get(m.code)||0)+qty
   if(!Number.isSafeInteger(total)||total<=0)return {error:'cut-quantity'}
   required.set(m.code,total)
  }
 }
 return {items:[...required].map(([code,quantity])=>({code,quantity}))}
}
// Additive, immutable reservations; never modify the imported Kardex.
// Retain reservations across snapshots whose actual cut-off is not known.
// Only a matching, audited rejection releases one. A later reconciliation
// requires verified evidence that the underlying movement is already reflected.
export const reservationSchema=`CREATE TABLE IF NOT EXISTS saba_final_cut_reservation_v1 (
 request_id TEXT NOT NULL,code TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity>0),
 source_sha TEXT NOT NULL,PRIMARY KEY(request_id,code))`
export const reservationIndex='CREATE INDEX IF NOT EXISTS saba_final_cut_reservation_code_v1 ON saba_final_cut_reservation_v1(code)'
const latest=`SELECT source_sha FROM saba_sepidar_kardex_import_v1 WHERE status='verified' ORDER BY received_date DESC,created_at DESC,source_sha DESC LIMIT 1`
export const stockSourceSql=`SELECT i.source_sha,i.received_date FROM saba_sepidar_kardex_import_v1 i WHERE i.source_sha=(${latest}) AND i.scope='company-total; no warehouse field; file cutoff not stated' AND i.expected_rows>0 AND i.expected_rows=(SELECT count(*) FROM saba_sepidar_kardex_balance_v1 b WHERE b.source_sha=i.source_sha)`
const assuredRelease=`EXISTS (SELECT 1 FROM saba_daily_inbox n JOIN saba_operator_report_review_audit a ON a.request_id=n.request_id AND a.original_payload=n.payload WHERE n.request_id=r.request_id AND n.status='rejected' AND a.decision='rejected' AND a.reviewed>0 AND (a.reviewer_kind='catalog-admin' OR a.reviewer_kind GLOB 'planning-manager-[1-9]*'))`
// This predicate is appended to the same guarded INSERT as the quotas and
// identity checks. D1 batch serializes that INSERT and the reservation write.
export const stockGateSql=` AND EXISTS (SELECT 1 FROM (${stockSourceSql}) source WHERE source.source_sha=?) AND NOT EXISTS (
 SELECT 1 FROM json_each(?) item WHERE NOT EXISTS (
 SELECT 1 FROM saba_sepidar_kardex_balance_v1 b WHERE b.source_sha=? AND b.code=json_extract(item.value,'$.code')
 AND b.unit='عدد' AND b.balance>=0 AND b.balance=CAST(b.balance AS INTEGER)
 AND b.balance >= json_extract(item.value,'$.quantity') + COALESCE((
 SELECT SUM(r.quantity) FROM saba_final_cut_reservation_v1 r WHERE r.code=b.code AND NOT ${assuredRelease}
 ),0)))`
export const reserveSql=`INSERT INTO saba_final_cut_reservation_v1(request_id,code,quantity,source_sha)
 SELECT ?,json_extract(item.value,'$.code'),json_extract(item.value,'$.quantity'),? FROM json_each(?) item
 WHERE EXISTS (SELECT 1 FROM saba_daily_inbox WHERE request_id=? AND payload=?)
 ON CONFLICT(request_id,code) DO NOTHING`
export async function prepareFinalCutGuard(db,report){
 const need=finalGownRequirements(report)
 if(need.error)return need
 if(!need.items.length)return {items:[]}
 try{
  await db.prepare(reservationSchema).run();await db.prepare(reservationIndex).run();await db.prepare(reviewAuditSchema).run()
  const source=await db.prepare(stockSourceSql).first()
  if(!source||!/^\d{4}\/\d{2}\/\d{2}$/.test(source.received_date)||!/^[a-f0-9]{64}$/.test(source.source_sha))return {error:'cut-source'}
  return {...need,source}
 }catch{return {error:'cut-source'}}
}
export function finalCutInsertSql(sql,guard){
 if(!guard.items.length)return sql
 return sql.replace(' ON CONFLICT(request_id) DO NOTHING',stockGateSql+' ON CONFLICT(request_id) DO NOTHING')
}
export async function runFinalCutInsert(db,sql,args,guard,id,payload){
 if(!guard.items.length)return db.prepare(sql).bind(...args).run()
 const json=JSON.stringify(guard.items),sha=guard.source.source_sha
 const [result]=await db.batch([
  db.prepare(finalCutInsertSql(sql,guard)).bind(...args,sha,json,sha),
  db.prepare(reserveSql).bind(id,sha,json,id,payload)
 ])
 return result
}
export async function finalCutAvailable(db,guard){
 if(!guard.items.length)return true
 const sha=guard.source.source_sha
 return !!await db.prepare('SELECT 1 AS available WHERE 1=1'+stockGateSql).bind(sha,JSON.stringify(guard.items),sha).first()
}
export function finalCutError(kind,sourceDate){
 const message=kind==='cut-model'?'برش مربوط به این مدل هنوز مشخص نیست.':kind==='cut-quantity'?'مصرف و ضایعات برش را مشخص کنید.':kind==='cut-source'?'موجودی برش قابل بررسی نیست.':'موجودی برش کافی نیست یا قابل تأیید نیست.'
 return createError({statusCode:409,statusMessage:'Production report not saved',message,data:{code:kind,sourceDate:sourceDate??null}})
}
