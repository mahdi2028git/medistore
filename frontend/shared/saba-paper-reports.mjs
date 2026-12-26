import {solar,tehranToday} from './saba-survey.mjs'
import {reportCatalog,wholeMaterialUnit} from './saba-operator-report.mjs'
const str=(v,max)=>typeof v==='string'&&v.length<=max
const nullable=(v,f)=>v===null||f(v)
const keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===k.slice().sort().join('|')
const code=v=>typeof v==='string'&&/^\d{7}$/.test(v)
const qty=(v,unit,positive=false)=>typeof v==='number'&&Number.isFinite(v)&&v>=(positive?0.000001:0)&&v<=10000000&&(wholeMaterialUnit(unit)?Number.isSafeInteger(v):Math.abs(v*1e6-Math.round(v*1e6))<1e-4)
const textRaw=v=>str(v,500)
const materialKeys=['nameRaw','codeRaw','netRaw','wasteRaw','unitRaw','code','net','waste','unit']
const rowKeys=['nameRaw','codeRaw','quantityRaw','unitRaw','code','quantity','unit','materials']
const material=m=>keys(m,materialKeys)&&['nameRaw','codeRaw','netRaw','wasteRaw','unitRaw'].every(k=>nullable(m[k],textRaw))&&nullable(m.code,code)&&nullable(m.unit,textRaw)&&nullable(m.net,v=>qty(v,m.unit))&&nullable(m.waste,v=>qty(v,m.unit))
const output=r=>keys(r,rowKeys)&&['nameRaw','codeRaw','quantityRaw','unitRaw'].every(k=>nullable(r[k],textRaw))&&nullable(r.code,code)&&nullable(r.unit,textRaw)&&nullable(r.quantity,v=>qty(v,r.unit,true))&&Array.isArray(r.materials)&&r.materials.length<=60&&r.materials.every(material)
export function validPaperPage(p,today=tehranToday()){
 return keys(p,['page','dateRaw','date','shop','stage','rawText','rows','uncertainty'])&&Number.isInteger(p.page)&&p.page>0&&p.page<=10000&&str(p.rawText,18000)&&p.rawText.trim().length>0&&nullable(p.dateRaw,textRaw)&&nullable(p.date,v=>solar(v)===v&&v<=today)&&nullable(p.shop,v=>['1','2'].includes(v))&&nullable(p.stage,v=>['cut','work','pack'].includes(v))&&Array.isArray(p.rows)&&p.rows.length<=40&&p.rows.every(output)&&Array.isArray(p.uncertainty)&&p.uncertainty.length<=50&&p.uncertainty.every(textRaw)
}
export function parsePaperImport(b,today=tehranToday()){
 if(!keys(b,['sourceSha256','sourceName','pages'])||typeof b.sourceSha256!=='string'||!/^[a-f0-9]{64}$/.test(b.sourceSha256)||!str(b.sourceName,250)||!b.sourceName.trim()||!Array.isArray(b.pages)||!b.pages.length||b.pages.length>30||!b.pages.every(p=>validPaperPage(p,today))||new Set(b.pages.map(p=>p.page)).size!==b.pages.length)return null
 return b
}
export function mappedPaperReview(original,mapped,snapshot,today=tehranToday()){
 if(!validPaperPage(mapped,today)||mapped.page!==original.page||mapped.dateRaw!==original.dateRaw||mapped.rawText!==original.rawText||!mapped.date||!mapped.shop||!mapped.stage||!mapped.rows.length||mapped.rows.length!==original.rows.length||mapped.uncertainty.length)return false
 const catalog=reportCatalog(snapshot,[mapped.shop]),goods=new Map(snapshot.catalog.map(g=>[g.code,g]))
 return mapped.rows.every((r,i)=>{
  const prior=original.rows[i],choice=catalog.products.find(g=>g.code===r.code)?.choices.some(c=>c.mode===mapped.stage&&c.unit===r.unit)
  return ['nameRaw','codeRaw','quantityRaw','unitRaw'].every(k=>r[k]===prior[k])&&choice&&qty(r.quantity,r.unit,true)&&r.materials.length===prior.materials.length&&r.materials.every((m,j)=>{
   const old=prior.materials[j],g=goods.get(m.code)
   return ['nameRaw','codeRaw','netRaw','wasteRaw','unitRaw'].every(k=>m[k]===old[k])&&g&&g.unit===m.unit&&qty(m.net,m.unit)&&nullable(m.waste,v=>qty(v,m.unit))
  })
 })
}
export const paperSchema="CREATE TABLE IF NOT EXISTS saba_paper_report_inbox_v1 (source_sha TEXT NOT NULL, page INTEGER NOT NULL, source_name TEXT NOT NULL, received INTEGER NOT NULL, actor TEXT NOT NULL, original_payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','checked')), checked_payload TEXT, checked_at INTEGER, checked_by TEXT, check_note TEXT, PRIMARY KEY(source_sha,page))"
export const paperInsertSql="INSERT INTO saba_paper_report_inbox_v1(source_sha,page,source_name,received,actor,original_payload) VALUES(?,?,?,?,?,?) ON CONFLICT(source_sha,page) DO NOTHING"
export const paperCheckSql="UPDATE saba_paper_report_inbox_v1 SET status='checked',checked_payload=?,checked_at=?,checked_by=?,check_note=? WHERE source_sha=? AND page=? AND status='pending' AND original_payload=?"

export const paperReviewAuditSchema="CREATE TABLE IF NOT EXISTS saba_paper_review_audit_v1 (review_id TEXT PRIMARY KEY,source_sha TEXT NOT NULL,page INTEGER NOT NULL,previous_payload TEXT,new_payload TEXT NOT NULL,reviewed INTEGER NOT NULL,actor TEXT NOT NULL,note TEXT NOT NULL)"
export const paperReviewInsertSql="INSERT INTO saba_paper_review_audit_v1(review_id,source_sha,page,previous_payload,new_payload,reviewed,actor,note) SELECT ?,source_sha,page,checked_payload,?,?,?,? FROM saba_paper_report_inbox_v1 WHERE source_sha=? AND page=? AND original_payload=? AND checked_payload IS ? ON CONFLICT(review_id) DO NOTHING"
export const paperReviewUpdateSql="UPDATE saba_paper_report_inbox_v1 SET status='checked',checked_payload=?,checked_at=?,checked_by=?,check_note=? WHERE source_sha=? AND page=? AND original_payload=? AND checked_payload IS ? AND EXISTS (SELECT 1 FROM saba_paper_review_audit_v1 a WHERE a.review_id=? AND a.source_sha=saba_paper_report_inbox_v1.source_sha AND a.page=saba_paper_report_inbox_v1.page AND a.previous_payload IS saba_paper_report_inbox_v1.checked_payload AND a.new_payload=?)"
