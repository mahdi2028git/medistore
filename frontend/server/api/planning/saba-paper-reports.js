import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {identity} from '../../utils/planning-team.js'
import {readOperatorBom} from '../../utils/saba-operator-bom.js'
import {parsePaperImport,mappedPaperReview,paperSchema,paperInsertSql,paperCheckSql} from '../../../shared/saba-paper-reports.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر')
 await requireSabaPlanningManager(event,method==='POST')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'دریافت گزارش ممکن نیست')
 const q=getQuery(event),exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_paper_report_inbox_v1'").first()
 if(method==='GET'){
  if(q.catalog==='1'){const snapshot=await readOperatorBom(db);return {goods:snapshot.catalog.map(({code,name,unit})=>({code,name,unit}))}}
  if(!exists)return {reports:[]}
  const {results}=await db.prepare("SELECT source_sha,page,source_name,status,original_payload,checked_payload,check_note FROM saba_paper_report_inbox_v1 ORDER BY received DESC,source_sha,page LIMIT 201").all()
  return {reports:results.slice(0,200).map(r=>({sourceSha256:r.source_sha,page:r.page,sourceName:r.source_name,status:r.status,original:JSON.parse(r.original_payload),checked:r.checked_payload?JSON.parse(r.checked_payload):null,note:r.check_note})),truncated:results.length>200}
 }
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))fail(415,'نوع درخواست معتبر نیست')
 const size=getRequestHeader(event,'content-length');if(size&&(!/^\d+$/.test(size)||Number(size)>1000000))fail(413,'فایل بیش از حد بزرگ است')
 const raw=await readRawBody(event,false);if(!raw||raw.length>1000000)fail(413,'فایل بیش از حد بزرگ است')
 let b;try{b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{fail(400,'فایل معتبر نیست')}
 const actor=await identity(event,true),actorId=actor.admin?'legacy-admin':'account-'+actor.user.id
 const now=Math.floor(Date.now()/1000)
 if(q.action==='check'){
  if(!exists||!b||b.confirmed!==true||typeof b.sourceSha256!=='string'||!/^[a-f0-9]{64}$/.test(b.sourceSha256)||!Number.isInteger(b.page)||typeof b.note!=='string'||b.note.trim().length<3||b.note.length>500)fail(400,'تأیید بررسی معتبر نیست')
  const row=await db.prepare("SELECT original_payload,status FROM saba_paper_report_inbox_v1 WHERE source_sha=? AND page=?").bind(b.sourceSha256,b.page).first()
  if(!row||row.status!=='pending')fail(409,'گزارش در انتظار بررسی نیست')
  const snapshot=await readOperatorBom(db)
  if(!mappedPaperReview(JSON.parse(row.original_payload),b.mapped,snapshot))fail(400,'تاریخ، کارگاه، مرحله، همه کدها، مقدار، واحد و موارد مبهم را بررسی کنید')
  const result=await db.prepare(paperCheckSql).bind(JSON.stringify(b.mapped),now,actorId,b.note.trim(),b.sourceSha256,b.page,row.original_payload).run()
  if(result.meta.changes!==1)fail(409,'گزارش تغییر کرده است')
  return {ok:true,status:'checked',productionEffect:false}
 }
 if(q.action!==undefined)fail(400,'درخواست نامعتبر')
 const data=parsePaperImport(b);if(!data)fail(400,'ساختار گزارش کاغذی معتبر نیست')
 await db.prepare(paperSchema).run()
 // Preserve source evidence and never replace a previously imported page.
 for(const p of data.pages){const old=await db.prepare("SELECT original_payload FROM saba_paper_report_inbox_v1 WHERE source_sha=? AND page=?").bind(data.sourceSha256,p.page).first();if(old&&old.original_payload!==JSON.stringify(p))fail(409,'این صفحه قبلاً با متن دیگری ثبت شده است')}
 const inserted=await db.batch(data.pages.map(p=>db.prepare(paperInsertSql).bind(data.sourceSha256,p.page,data.sourceName,now,actorId,JSON.stringify(p))))
 return {ok:true,inserted:inserted.reduce((n,r)=>n+(r.meta.changes||0),0),submitted:data.pages.length,status:'pending',productionEffect:false}
})
