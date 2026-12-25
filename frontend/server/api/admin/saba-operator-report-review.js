import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {identity} from '../../utils/planning-team.js'
import {readOperatorBom} from '../../utils/saba-operator-bom.js'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
import {parseReviewDecision,readNativeReport,nativeReviewStatus,verifyNativeForApproval,decisionReplay,nativeReportForReview,reviewAuditSchema,reviewLookupSql,reviewInsertWithActorSql,reviewUpdateSql} from '../../../shared/saba-operator-report-review.mjs'
import {reportVersion} from '../../../shared/saba-operator-report.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر.')
 const scope=await requireSabaPlanningManager(event,method==='POST')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'دریافت گزارش موقتاً ممکن نیست.')
 const today=tehranToday()
 if(method==='GET'){
  const q=getQuery(event),date=q.date??today,shop=q.workshop
  if(typeof date!=='string'||solar(date)!==date||date>today||!scope.allowed.includes(shop))fail(400,'کارگاه و تاریخ معتبر لازم است.')
  const {results}=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_daily_inbox','saba_operator_report_review_audit')").all(),names=new Set((results??[]).map(r=>r.name))
  if(!names.has('saba_daily_inbox'))return {date,shop,reports:[],truncated:false}
  const join=names.has('saba_operator_report_review_audit'),audit=join?',a.decision AS audited_decision,a.reason AS reviewed_reason,a.reviewed,a.reviewer_kind':',NULL AS audited_decision,NULL AS reviewed_reason,NULL AS reviewed,NULL AS reviewer_kind'
  const sql="SELECT i.request_id,i.received,i.status,i.payload"+audit+" FROM saba_daily_inbox i "+(join?'LEFT JOIN saba_operator_report_review_audit a ON a.request_id=i.request_id AND a.original_payload=i.payload ':'')+"WHERE i.status<>'voided' AND json_valid(i.payload) AND json_extract(i.payload,'$.version')='internal-report-v1' AND CAST(json_extract(i.payload,'$.shop') AS TEXT)=? AND json_extract(i.payload,'$.date')=? ORDER BY i.received DESC LIMIT 101"
  const found=await db.prepare(sql).bind(shop,date).all()
  const reports=(found.results??[]).slice(0,100).map(row=>nativeReportForReview(row,today)).filter(Boolean)
  return {date,shop,reports,truncated:(found.results??[]).length>100,invalid:reports.length!==Math.min((found.results??[]).length,100)}
 }
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))fail(415,'نوع درخواست معتبر نیست.')
 const length=getRequestHeader(event,'content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>4096))fail(413,'درخواست بیش از حد بزرگ است.')
 const rawBody=await readRawBody(event,false);if(!rawBody||rawBody.length>4096||length&&Number(length)!==rawBody.length)fail(413,'اندازه درخواست معتبر نیست.')
 let input;try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(rawBody))}catch{fail(400,'درخواست نامعتبر.')}
 const decision=parseReviewDecision(input,today);if(!decision||!scope.allowed.includes(decision.shop))fail(400,'تصمیم، تاریخ، کارگاه و تأیید مدیر را بررسی کنید.')
 await db.prepare(reviewAuditSchema).run()
 const raw=await db.prepare(reviewLookupSql).bind(decision.id).first(),p=readNativeReport(raw,today)
 if(!p||p.date!==decision.date||String(p.shop)!==decision.shop)fail(404,'گزارش معتبر برای این کارگاه و تاریخ پیدا نشد.')
 if(decisionReplay(raw,decision))return {ok:true,id:decision.id,status:decision.decision}
 if(nativeReviewStatus(raw)!=='pending')fail(409,'این گزارش قبلاً بررسی شده یا نیازمند بررسی سابقه است.')
 if(decision.decision==='approved'){
  let snapshot;try{snapshot=await readOperatorBom(db)}catch{fail(503,'منبع خصوصی فرمول برای تأیید قابل دریافت نیست.')}
  if(!verifyNativeForApproval(raw,snapshot,today))fail(409,'نسخه فرمول یا محتوای گزارش با منبع ثبت‌شده همخوان نیست؛ تأیید انجام نشد.')
 }
 const actor=await identity(event,true),reviewer=actor.admin?'catalog-admin':'planning-manager-'+actor.user.id
 const now=Math.floor(Date.now()/1000)
 // D1 batch is atomic. Audit captures original immutable payload before final status becomes visible.
 await db.batch([db.prepare(reviewInsertWithActorSql).bind(decision.decision,now,reviewer,decision.reason,decision.id,raw.payload,reportVersion),db.prepare(reviewUpdateSql).bind(decision.decision,decision.id,raw.payload,decision.decision,decision.reason)])
 const final=await db.prepare(reviewLookupSql).bind(decision.id).first()
 if(!decisionReplay(final,decision))fail(409,'گزارش همزمان تغییر کرده؛ دوباره بارگیری کنید.')
 return {ok:true,id:decision.id,status:decision.decision}
})
