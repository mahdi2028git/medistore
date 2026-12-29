
import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {identity} from '../../utils/planning-team.js'
import {readOperatorBom} from '../../utils/saba-operator-bom.js'
import {savedProductionPlan} from '../../utils/saba-production-settings.js'
import {receivedWorkshopReports} from '../../utils/saba-received-reports.js'
import {readPaperHistory} from '../../utils/saba-paper-history.js'
import {normalizeProductName} from '../../../shared/product-name-search.mjs'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
import {validPaperPage,paperSchema,paperInsertSql} from '../../../shared/saba-paper-reports.mjs'
import {analyzePaperIntake,validPaperMeta,nativePaperCandidate,structuredPaperText,intakeSchema,intakeLookup,nativeConflict,reviewAttemptSchema} from '../../../shared/saba-paper-auto.mjs'
import {schema,indexSql} from '../../../shared/saba-public-daily.mjs'
import {prepareFinalCutGuard,finalCutInsertSql,reserveSql} from '../../utils/saba-final-cut-guard.js'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
const hash=v=>/^[a-f0-9]{64}$/.test(v??'')
const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',v)),b=>b.toString(16).padStart(2,'0')).join('')
const uuid=h=>h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32)
const sourceId=async(h,p)=>uuid(await digest(new TextEncoder().encode(h+':'+p)))
const scopeShop=(scope,shop)=>shop?scope.allowed.includes(shop):scope.allowed.length===2
const parse=v=>{try{return JSON.parse(v)}catch{return null}}

const intakeInsert=`INSERT INTO saba_paper_auto_intake_v1(source_sha,page,actor,received,source_name,shop,status,native_id,original_payload,analysis) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(source_sha,page) DO NOTHING`
const publicResult=r=>({status:r.status,nativeId:r.native_id??null,...(parse(r.analysis)??{}),duplicate:true,productionEffect:false})
export default defineEventHandler(async event=>{
 const method=getMethod(event),scope=await requireSabaPlanningManager(event,method==='POST')
 if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر است.')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات گزارش در دسترس نیست.')
 const query=getQuery(event),today=tehranToday()
 if(method==='GET'){
  const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_paper_auto_intake_v1'").first();if(!exists)return {reports:[]}
  const marks=scope.allowed.map(()=>'?').join(','),allowUnassigned=scope.allowed.length===2
  const {results}=await db.prepare("SELECT source_sha,page,source_name,shop,status,native_id,received,analysis,original_payload FROM saba_paper_auto_intake_v1 WHERE (shop IN ("+marks+")"+(allowUnassigned?" OR shop='unassigned'":"")+") ORDER BY received DESC LIMIT 20").bind(...scope.allowed).all()
  return {reports:(results??[]).map(r=>({sourceSha256:r.source_sha,page:r.page,sourceName:r.source_name,shop:r.shop,status:r.status,nativeId:r.native_id,reason:(parse(r.analysis)?.reasons??[]).slice(0,5),calculations:parse(r.analysis)?.calculations??null,original:parse(r.original_payload),mapped:parse(r.analysis)?.mappedPage??null,meta:parse(r.analysis)?.sourceMeta??null}))}
 }
 if(Object.keys(query).length||!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))fail(415,'نوع فایل نامعتبر است.')
 const declared=getRequestHeader(event,'content-length');if(declared&&(!/^\d+$/.test(declared)||Number(declared)>950000))fail(413,'فایل بیش از حد بزرگ است.')
 const bytes=await readRawBody(event,false);if(!bytes||bytes.length>950000)fail(413,'فایل بیش از حد بزرگ است.')
 let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{fail(400,'ساختار گزارش نامعتبر است.')}
 if(!body||!hash(body.sourceSha256)||typeof body.sourceName!=='string'||body.sourceName.length>250||!body.sourceName.trim()||!['structured','extracted','image','manual','manual-confirmed'].includes(body.mode)||!validPaperPage(body.page,today)||!validPaperMeta(body.meta)||!scopeShop(scope,body.page.shop))fail(400,'اطلاعات گزارش یا کارگاه معتبر نیست.')
 const sha=body.sourceSha256,pageNo=body.page.page,now=Math.floor(Date.now()/1000),actor=await identity(event,true),actorId=actor.admin?'legacy-admin':'account-'+actor.user.id
 await db.prepare(intakeSchema).run();await db.prepare(paperSchema).run();await db.prepare(schema).run();await db.prepare(indexSql).run()
 const prior=await db.prepare(intakeLookup).bind(sha,pageNo).first()
 const promote=body.mode==='manual-confirmed';if(prior&&!scopeShop(scope,prior.shop==='unassigned'?null:prior.shop))fail(403,'دسترسی این گزارش مجاز نیست.');if(promote&&prior?.status==='native-pending')return publicResult(prior);if(promote&&(!prior||prior.status!=='pending'||body.confirmed!==true||typeof body.reviewNote!=='string'||body.reviewNote.trim().length<3||body.reviewNote.length>500))fail(409,'ابتدا گزارش را برای بررسی ذخیره کنید و سپس تأیید کنید.');if(prior&&!promote)return publicResult(prior)
 if(promote){await db.prepare(reviewAttemptSchema).run();const stateTable=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_report_owner_state_v1'").first();if(stateTable&&await db.prepare('SELECT revision FROM saba_report_owner_state_v1 WHERE record_key=?').bind('paper:'+sha+':'+pageNo).first())fail(409,'این گزارش تغییر داده شده؛ از سوابق بررسی کنید.')}
 let original=body.page,meta=body.meta??{},trusted=promote,extra=[];if(promote)original={...original,uncertainty:[]}
 // Only the original UTF-8 source whose byte digest matches can qualify for
 // automatic native pending. Extracted browser data/OCR never gets that privilege.
 if(body.mode==='structured'&&typeof body.sourceText==='string'&&body.sourceText.length<=500000){
  const sourceBytes=new TextEncoder().encode(body.sourceText)
  if(await digest(sourceBytes)===sha){
   const parsed=structuredPaperText(body.sourceText,today),raw=parsed?.find(p=>p.page.page===pageNo)
   if(raw&&scopeShop(scope,raw.page.shop)){original=raw.page;meta=raw.meta;trusted=true}
  }
 }
 if(!trusted)extra.push(body.mode==='image'?'متن عکس خودکار یا دستی خوانده شده؛ نیاز به تأیید دارد.':'مقادیر فایل باید با اصل گزارش بررسی شوند.')
 const snapshot=await readOperatorBom(db),analysis=analyzePaperIntake(original,snapshot,meta,today);if(!analysis)fail(400,'گزارش قابل بررسی نیست.')
 if(body.mode==='image'&&meta.ocrTruncated===true)extra.push('خواندن عکس ناقص بوده است؛ اصل نوشته‌ها را بررسی کنید.')
 if(original.date!==today&&!(promote&&original.stage==='cut'&&original.date&&original.date<today))extra.push('گزارش مربوط به روز جاری نیست؛ نیاز به بررسی دارد.')
 if(original.date&&original.shop&&analysis.page.rows.some(r=>r.code)){
  const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_sepidar_daily_receipts','saba_sepidar_daily_orders','saba_sepidar_order_header_v1','saba_sepidar_order_import_v1','saba_cutting_daily','saba_daily_inbox','saba_google_approved','saba_operator_report_review_audit')").all()).results.map(x=>x.name))
  const codes=JSON.stringify(analysis.page.rows.filter(r=>r.code).map(r=>r.code)),match=new Set(JSON.parse(codes)),matchNames=new Set(snapshot.catalog.filter(g=>match.has(g.code)).map(g=>normalizeProductName(g.name)));const sameRow=x=>match.has(x.code)||!x.code&&typeof x.name==='string'&&matchNames.has(normalizeProductName(x.name))
  const [native,paper]=await Promise.all([receivedWorkshopReports(db,names,original.date.slice(0,7),original.shop,undefined,original.date),readPaperHistory(db,scope,{workshop:original.shop,month:original.date.slice(0,7)}).catch(()=>({reports:[],invalid:true}))])
  if(native.invalid||native.truncated||paper.invalid||paper.truncated)extra.push('سوابق موجود کامل نیست؛ ثبت نیاز به بررسی دارد.')
  if(native.reports.some(r=>!['rejected','voided'].includes(r.status)&&r.rows.some(sameRow))||paper.reports.some(r=>r.id!==sha+':'+pageNo&&r.date===original.date&&r.rows.some(x=>match.has(x.code))))extra.push('کالای این گزارش در سوابق سایت دیده شد؛ از ثبت تکراری جلوگیری شد.')
  if(names.has('saba_sepidar_daily_receipts')&&await db.prepare("SELECT 1 AS found FROM saba_sepidar_daily_receipts WHERE workshop=? AND receipt_date=? AND product_code IN (SELECT value FROM json_each(?)) LIMIT 1").bind(original.shop,original.date,codes).first())extra.push('رسید همین کالا در سوابق سپیدار دیده شد؛ نیاز به بررسی تکرار.')
  if(['saba_sepidar_order_header_v1','saba_sepidar_order_import_v1'].every(t=>names.has(t))&&await db.prepare("SELECT 1 AS found FROM saba_sepidar_order_header_v1 h JOIN saba_sepidar_order_import_v1 i ON i.source_sha=h.import_sha AND i.status='active' WHERE h.workshop=? AND h.order_date=? AND h.actual_production>0 AND h.product_code IN (SELECT value FROM json_each(?)) LIMIT 1").bind(original.shop,original.date,codes).first())extra.push('تولید واقعی همین کالا در سفارش سپیدار ثبت شده؛ نیاز به بررسی تکرار.')
 }
 const oldPaper=await db.prepare("SELECT original_payload FROM saba_paper_report_inbox_v1 WHERE source_sha=? AND page=?").bind(sha,pageNo).first()
 if(oldPaper&&!promote)extra.push('این صفحه قبلاً در گزارش‌های کاغذی ذخیره شده است.')
 const id=await sourceId(sha,pageNo),closed=original.shop?(await savedProductionPlan(db,(original.date??today).slice(0,7),original.shop))?.plan?.closed??[]:[]
 let candidate=trusted&&!extra.length?nativePaperCandidate(analysis,meta,snapshot,today,closed,id,{confirmed:promote}):null
 if(trusted&&!candidate&&!analysis.reasons.length&&!extra.length)extra.push('گزارش با فرم فعلی تولید سازگار نیست.')
 const prepared={reasons:[...new Set([...analysis.reasons,...extra])].slice(0,50),calculations:analysis.calculations,formulaSource:snapshot.sourceSha256,mappedPage:analysis.page,sourceMeta:meta}
 const originalJSON=promote?prior.original_payload:JSON.stringify(original),shop=original.shop??'unassigned';if(promote){prepared.reviewedPage=original;prepared.reviewedMeta=meta;prepared.reviewedBy=actorId;prepared.reviewedAt=now;prepared.reviewNote=body.reviewNote.trim()}
 if(candidate){
  const guard=await prepareFinalCutGuard(db,candidate)
  if(guard.error){prepared.reasons.push('موجودی یا فرمول برش مدل نهایی قابل تأیید نیست.');candidate=null}
  else{
   const {id:ignore,...report}=candidate,scopeId=actor.admin?'manager-paper-admin':'manager-paper-'+actor.user.id
   const payload=JSON.stringify({...report,submittedBy:actor.admin?null:actor.user.id,submittedVia:'manager-paper',submitterScope:scopeId})
   const codes=JSON.stringify(candidate.rows.map(r=>r.productCode))
   const sql="INSERT INTO saba_daily_inbox(request_id,received,status,payload) SELECT ?,?,'pending',? WHERE "+(promote?"EXISTS (SELECT 1 FROM saba_paper_auto_intake_v1 WHERE source_sha=? AND page=? AND status='pending' AND analysis=?) AND EXISTS (SELECT 1 FROM saba_paper_report_inbox_v1 WHERE source_sha=? AND page=?)":"NOT EXISTS (SELECT 1 FROM saba_paper_auto_intake_v1 WHERE source_sha=? AND page=?) AND NOT EXISTS (SELECT 1 FROM saba_paper_report_inbox_v1 WHERE source_sha=? AND page=?)")+nativeConflict+" ON CONFLICT(request_id) DO NOTHING"
   const args=[id,now,payload,sha,pageNo,...(promote?[prior.analysis]:[]),sha,pageNo,original.shop,original.date,codes],batch=[]
   if(guard.items.length){const stockJson=JSON.stringify(guard.items),source=guard.source.source_sha;batch.push(db.prepare(finalCutInsertSql(sql,guard)).bind(...args,source,stockJson,source),db.prepare(reserveSql).bind(id,source,stockJson,id,payload))}
   else batch.push(db.prepare(sql).bind(...args))
   if(promote){const reviewed=JSON.stringify(prepared),attempt=crypto.randomUUID();batch.push(db.prepare("UPDATE saba_paper_auto_intake_v1 SET status='native-pending',native_id=?,shop=?,analysis=? WHERE source_sha=? AND page=? AND status='pending' AND analysis=? AND EXISTS (SELECT 1 FROM saba_daily_inbox WHERE request_id=? AND payload=?)").bind(id,shop,reviewed,sha,pageNo,prior.analysis,id,payload),db.prepare("INSERT INTO saba_paper_auto_review_attempt_v1(attempt_id,source_sha,page,actor,received,previous_analysis,reviewed_analysis) SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM saba_paper_auto_intake_v1 WHERE source_sha=? AND page=? AND status='native-pending' AND native_id=? AND analysis=?)").bind(attempt,sha,pageNo,actorId,now,prior.analysis,reviewed,sha,pageNo,id,reviewed))}
   else batch.push(db.prepare("INSERT INTO saba_paper_auto_intake_v1(source_sha,page,actor,received,source_name,shop,status,native_id,original_payload,analysis) SELECT ?,?,?,?,?,?,'native-pending',?,?,? WHERE EXISTS (SELECT 1 FROM saba_daily_inbox WHERE request_id=? AND payload=?) ON CONFLICT(source_sha,page) DO NOTHING").bind(sha,pageNo,actorId,now,body.sourceName,shop,id,originalJSON,JSON.stringify(prepared),id,payload))
   const inserted=await db.batch(batch)
   const saved=await db.prepare(intakeLookup).bind(sha,pageNo).first();if(saved&&saved.status==='native-pending'){if(!scopeShop(scope,saved.shop==='unassigned'?null:saved.shop))fail(403,'دسترسی این گزارش مجاز نیست.');return {...publicResult(saved),duplicate:inserted[0].meta.changes!==1}}
   prepared.reasons.push('ثبت خودکار به علت احتمال تکرار یا کسری موجودی انجام نشد.')
  }
 }
 if(promote){
  if(!prepared.reasons.length)prepared.reasons=['گزارش هنوز قابل ثبت قطعی نیست.']
  const revised=JSON.stringify(prepared),attempt=crypto.randomUUID()
  const results=await db.batch([
   db.prepare("INSERT INTO saba_paper_auto_review_attempt_v1(attempt_id,source_sha,page,actor,received,previous_analysis,reviewed_analysis) SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM saba_paper_auto_intake_v1 WHERE source_sha=? AND page=? AND status='pending' AND analysis=?)").bind(attempt,sha,pageNo,actorId,now,prior.analysis,revised,sha,pageNo,prior.analysis),
   db.prepare("UPDATE saba_paper_auto_intake_v1 SET analysis=? WHERE source_sha=? AND page=? AND status='pending' AND analysis=? AND EXISTS (SELECT 1 FROM saba_paper_auto_review_attempt_v1 WHERE attempt_id=?)").bind(revised,sha,pageNo,prior.analysis,attempt)
  ])
  const latest=await db.prepare(intakeLookup).bind(sha,pageNo).first()
  if(!latest||!scopeShop(scope,latest.shop==='unassigned'?null:latest.shop))fail(409,'نسخه گزارش تغییر کرده است.')
  return {...publicResult(latest),duplicate:results[1].meta.changes!==1}
 }
 // Queue is text-only. Preserve original raw transcription and source hash.
 const queued={...analysis.page,uncertainty:prepared.reasons.length?prepared.reasons.slice(0,50):['گزارش نیاز به بررسی دارد.']}
 // Mark queue first and insert original evidence atomically only if queue exists.
 const batch=[db.prepare(intakeInsert).bind(sha,pageNo,actorId,now,body.sourceName,shop,'pending',null,originalJSON,JSON.stringify(prepared)),db.prepare("INSERT INTO saba_paper_report_inbox_v1(source_sha,page,source_name,received,actor,original_payload) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM saba_paper_auto_intake_v1 WHERE source_sha=? AND page=? AND status='pending') ON CONFLICT(source_sha,page) DO NOTHING").bind(sha,pageNo,body.sourceName,now,actorId,JSON.stringify(queued),sha,pageNo)]
 const results=await db.batch(batch),saved=await db.prepare(intakeLookup).bind(sha,pageNo).first()
 if(!saved||!scopeShop(scope,saved.shop==='unassigned'?null:saved.shop))fail(409,'ذخیره گزارش تأیید نشد.')
 return {...publicResult(saved),duplicate:results[0].meta.changes!==1}
})
