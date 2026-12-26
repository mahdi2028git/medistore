import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {identity} from '../../utils/planning-team.js'
import {readOperatorBom} from '../../utils/saba-operator-bom.js'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
import {parsePaperImport,mappedPaperReview,paperSchema,paperInsertSql,paperReviewAuditSchema,paperReviewInsertSql,paperReviewUpdateSql} from '../../../shared/saba-paper-reports.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر')
 const scope=await requireSabaPlanningManager(event,method==='POST')
 if(method==='POST'&&scope.admin!==true)fail(403,'دسترسی مالک اصلی لازم است')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'دریافت گزارش ممکن نیست')
 const q=getQuery(event),exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_paper_report_inbox_v1'").first()
 if(method==='GET'){
  if(q.catalog==='1'){const snapshot=await readOperatorBom(db);return {goods:snapshot.catalog.map(({code,name,unit})=>({code,name,unit}))}}
  if(q.date!==undefined&&(typeof q.date!=='string'||solar(q.date)!==q.date||q.date>tehranToday()))fail(400,'تاریخ معتبر نیست')
  if(q.workshop!==undefined&&!['1','2'].includes(q.workshop))fail(400,'کارگاه معتبر نیست')
  if(q.month!==undefined&&(typeof q.month!=='string'||solar(q.month+'/01')!==q.month+'/01'||q.month>tehranToday().slice(0,7)))fail(400,'ماه معتبر نیست')
  if(q.source!==undefined&&(typeof q.source!=='string'||!/^[a-f0-9]{64}$/.test(q.source)))fail(400,'شناسه مستند معتبر نیست')
  if(q.page!==undefined&&(typeof q.page!=='string'||!/^\d{1,5}$/.test(q.page)||Number(q.page)<1||Number(q.page)>10000||!q.source))fail(400,'صفحه معتبر نیست')
  const bucketTable=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_paper_date_interpretations_v1'").first()
  if(!exists)return q.summary==='1'?{count:0,pending:0,checked:0}:{reports:[]}
  const where=[],args=[];for(const [field,value] of [['date',q.date],['shop',q.workshop]])if(value!==undefined){where.push("json_extract(COALESCE(checked_payload,original_payload),'$."+field+"')=?");args.push(value)}
  if(q.source!==undefined){where.push('source_sha=?');args.push(q.source)}
  if(q.page!==undefined){where.push('page=?');args.push(Number(q.page))}
  if(q.precision==='month'){if(!q.month||q.date!==undefined)fail(400,'بازه ماه معتبر لازم است');if(!bucketTable)return {reports:[]};where.push("EXISTS (SELECT 1 FROM saba_paper_date_interpretations_v1 b WHERE b.source_sha=saba_paper_report_inbox_v1.source_sha AND b.page=saba_paper_report_inbox_v1.page AND b.bucket_date=?)");args.push(q.month+'/01')}
  const condition=where.length?' WHERE '+where.join(' AND '):''
  if(q.summary==='1'){const r=await db.prepare("SELECT count(*) AS count,COALESCE(sum(status='pending'),0) AS pending,COALESCE(sum(status='checked'),0) AS checked FROM saba_paper_report_inbox_v1"+condition).bind(...args).first();let monthOnly=0;if(bucketTable&&q.date&&q.workshop){const b=await db.prepare("SELECT count(*) AS n FROM saba_paper_date_interpretations_v1 b JOIN saba_paper_report_inbox_v1 i ON i.source_sha=b.source_sha AND i.page=b.page WHERE b.bucket_date=? AND json_extract(i.original_payload,'$.shop')=? AND json_extract(COALESCE(i.checked_payload,i.original_payload),'$.date') IS NULL").bind(q.date.slice(0,7)+'/01',q.workshop).first();monthOnly=b?.n??0}return {...r,monthOnly}}
  const {results}=await db.prepare("SELECT source_sha,page,source_name,status,original_payload,checked_payload,check_note FROM saba_paper_report_inbox_v1"+condition+" ORDER BY received DESC,source_sha,page LIMIT 201").bind(...args).all()
  const tables=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_paper_transcription_corrections_v1','saba_paper_source_notes_v1')").all()).results.map(r=>r.name)),sources=[...new Set(results.map(r=>r.source_sha))],corrections=[],notes=[],buckets=[]
  for(const hash of sources.slice(0,20)){if(bucketTable)buckets.push(...(await db.prepare('SELECT source_sha,page,bucket_date,precision,date_raw,reason FROM saba_paper_date_interpretations_v1 WHERE source_sha=? LIMIT 200').bind(hash).all()).results);if(tables.has('saba_paper_transcription_corrections_v1'))corrections.push(...(await db.prepare('SELECT source_sha,page,revision,payload FROM saba_paper_transcription_corrections_v1 WHERE source_sha=? ORDER BY revision DESC LIMIT 200').bind(hash).all()).results);if(tables.has('saba_paper_source_notes_v1')&&!q.date)notes.push(...(await db.prepare('SELECT source_sha,page,source_name,payload FROM saba_paper_source_notes_v1 WHERE source_sha=? ORDER BY page LIMIT 100').bind(hash).all()).results)}
  return {reports:results.slice(0,200).map(r=>({sourceSha256:r.source_sha,page:r.page,sourceName:r.source_name,status:r.status,original:JSON.parse(r.original_payload),checked:r.checked_payload?JSON.parse(r.checked_payload):null,note:r.check_note,dateInterpretation:buckets.find(b=>b.source_sha===r.source_sha&&b.page===r.page)??null,corrections:corrections.filter(c=>c.source_sha===r.source_sha&&c.page===r.page).map(c=>({...JSON.parse(c.payload),revision:c.revision}))})),notes:notes.map(n=>({sourceSha256:n.source_sha,sourceName:n.source_name,...JSON.parse(n.payload)})),truncated:results.length>200}
 }
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))fail(415,'نوع درخواست معتبر نیست')
 const size=getRequestHeader(event,'content-length');if(size&&(!/^\d+$/.test(size)||Number(size)>1000000))fail(413,'فایل بیش از حد بزرگ است')
 const raw=await readRawBody(event,false);if(!raw||raw.length>1000000)fail(413,'فایل بیش از حد بزرگ است')
 let b;try{b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{fail(400,'فایل معتبر نیست')}
 const actor=await identity(event,true),actorId=actor.admin?'legacy-admin':'account-'+actor.user.id
 const now=Math.floor(Date.now()/1000)
 if(q.action==='check'){
  if(!exists||!b||b.confirmed!==true||typeof b.sourceSha256!=='string'||!/^[a-f0-9]{64}$/.test(b.sourceSha256)||!Number.isInteger(b.page)||typeof b.note!=='string'||b.note.trim().length<3||b.note.length>500)fail(400,'تأیید بررسی معتبر نیست')
  const ownerTable=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_report_owner_state_v1'").first()
  if(ownerTable&&await db.prepare("SELECT revision FROM saba_report_owner_state_v1 WHERE record_key=?").bind('paper:'+b.sourceSha256+':'+b.page).first())fail(409,'ویرایش این گزارش از فهرست گزارش‌ها انجام می‌شود')
  const row=await db.prepare("SELECT original_payload,status,checked_payload FROM saba_paper_report_inbox_v1 WHERE source_sha=? AND page=?").bind(b.sourceSha256,b.page).first()
  if(!row||!['pending','checked'].includes(row.status)||!Object.hasOwn(b,'expectedChecked')||b.expectedChecked!==row.checked_payload)fail(409,'نسخه گزارش تغییر کرده است؛ دوباره بارگیری کنید')
  const snapshot=await readOperatorBom(db)
  if(!mappedPaperReview(JSON.parse(row.original_payload),b.mapped,snapshot))fail(400,'تاریخ، کارگاه، مرحله، همه کدها، مقدار، واحد و موارد مبهم را بررسی کنید')
  const next=JSON.stringify(b.mapped),id=crypto.randomUUID(),expected=row.checked_payload
  await db.prepare(paperReviewAuditSchema).run()
  const result=await db.batch([db.prepare(paperReviewInsertSql).bind(id,next,now,actorId,b.note.trim(),b.sourceSha256,b.page,row.original_payload,expected),db.prepare(paperReviewUpdateSql).bind(next,now,actorId,b.note.trim(),b.sourceSha256,b.page,row.original_payload,expected,id,next)])
  if(result[1].meta.changes!==1)fail(409,'گزارش تغییر کرده است')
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
