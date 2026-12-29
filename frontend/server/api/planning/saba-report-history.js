import {requireInternalProduction,requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {readReportOwnerStates} from '../../utils/saba-report-owner.js'
import {historyOwnerProjection} from '../../../shared/saba-report-owner.mjs'
import {groupWorkshopReports} from '../../../shared/saba-report-day-groups.mjs'
import {identity} from '../../utils/planning-team.js'
import {readPaperHistory} from '../../utils/saba-paper-history.js'
import {receivedWorkshopReports} from '../../utils/saba-received-reports.js'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
import {readNativeReport,reviewLookupSql} from '../../../shared/saba-operator-report-review.mjs'
import {parseVoid,canVoid,validVoid,voidReplay,pendingVoidStatus,voidAuditSchema,voidInsertSql,voidUpdateSql,voidLookupSql} from '../../../shared/saba-report-history.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر')
 const scope=method==='POST'?await requireSabaPlanningManager(event,true):await requireInternalProduction(event)
 if(method==='POST'&&scope.admin!==true)fail(403,'دسترسی مالک اصلی لازم است')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'گزارش‌ها موقتاً قابل دریافت نیست')
 const today=tehranToday(),q=getQuery(event),month=q.month??today.slice(0,7)
 if(!(method==='GET'&&month==='all')&&(typeof month!=='string'||solar(month+'/01')!==month+'/01'||month>today.slice(0,7)))fail(400,'ماه معتبر نیست')
 if(q.workshop!==undefined&&!scope.allowed.includes(q.workshop))fail(403,'دسترسی این کارگاه مجاز نیست')
 const names=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('saba_cutting_daily','saba_daily_inbox','saba_google_approved','saba_operator_report_review_audit','saba_operator_report_void_audit_v1')").all()).results.map(r=>r.name))
 if(method==='GET'){
  const filter=q.filter??'visible',sepidar=q.sepidar??'all',requestedPage=q.page===undefined?1:Number(q.page)
  if(!['all','registered','missing','review'].includes(sepidar)||!['visible','voided','approved','unreviewed'].includes(filter)||filter==='voided'&&scope.admin!==true||!Number.isSafeInteger(requestedPage)||requestedPage<1||requestedPage>10000)fail(400,'فیلتر یا صفحه معتبر نیست')
  const shops=q.workshop?[q.workshop]:scope.allowed,reports=[];let truncated=false,invalid=false
  for(const shop of shops){
   const data=await receivedWorkshopReports(db,names,month==='all'?null:month,shop,today);truncated||=data.truncated;invalid||=data.invalid
   for(const r of data.reports)reports.push({id:r.recordId,shop,date:r.date,status:r.status,received:r.received,source:r.source,native:r.native===true,unverifiedForm:r.unverifiedForm===true,canVoid:canVoid(scope,r),canApprove:scope.manager===true&&r.native===true&&r.status==='pending',rows:r.rows.map(x=>({code:x.code,name:x.name,quantity:x.quantity,unit:x.unit,station:x.station,stage:x.stage??null,rollCount:x.rollCount??null,rollLengthMeters:x.rollLengthMeters??null,rollTotalMeters:x.rollTotalMeters??null}))})
  }
  const paper=await readPaperHistory(db,scope,{...(q.workshop?{workshop:q.workshop}:{})}).catch(()=>({reports:[],invalid:true,truncated:false}))
  truncated||=paper.truncated;invalid||=paper.invalid
  for(const r of paper.reports)reports.push({...r,canVoid:false,canApprove:false})
  const states=await readReportOwnerStates(db,scope)
  const main=historyOwnerProjection(reports,states,scope,filter==='voided'?'voided':'visible'),legacy=scope.admin&&['visible','voided'].includes(filter)?historyOwnerProjection(reports,states,scope,'deleted'):[]
  const projected=[...main,...legacy].map(r=>({...r,reviewStatus:['approved','checked'].includes(r.status)?'approved':['voided','deleted','rejected'].includes(r.status)?'voided':'unreviewed'})).filter(r=>(filter==='visible'||r.reviewStatus===filter)&&(!q.workshop||r.shop===q.workshop)&&(month==='all'||(r.month??r.date?.slice(0,7))===month)&&(sepidar==='all'||(r.sepidarStatus??'review')===sepidar||r.rows?.some(x=>x.sepidarStatus===sepidar)))
  const groups=groupWorkshopReports(projected),pageCount=Math.max(1,Math.ceil(groups.length/20)),page=Math.min(requestedPage,pageCount)
  const pageReports=groups.slice((page-1)*20,page*20).flatMap(g=>g.reports)
  return {today,month,allowed:scope.allowed,manager:scope.manager,owner:scope.admin===true,reports:pageReports,truncated,invalid,page,pageCount,totalReports:projected.length,filter,sepidar}
 }
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))fail(415,'نوع درخواست معتبر نیست')
 const length=getRequestHeader(event,'content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>4096))fail(413,'درخواست بیش از حد بزرگ است')
 const body=await readRawBody(event,false);if(!body||body.length>4096||length&&Number(length)!==body.length)fail(413,'اندازه درخواست معتبر نیست')
 let input;try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body))}catch{fail(400,'درخواست نامعتبر')}
 const d=parseVoid(input,today);if(!d||!scope.allowed.includes(d.shop))fail(400,'گزارش و دلیل ابطال را بررسی کنید')
 if(!names.has('saba_daily_inbox'))fail(404,'گزارش پیدا نشد')
 // A separate immutable audit preserves the original report. Never void an approved report.
 await db.prepare(voidAuditSchema).run()
 const raw=await db.prepare(voidLookupSql).bind(d.id).first()
 if(!validVoid(raw,d,today))fail(404,'گزارش پیدا نشد')
 if(voidReplay(raw,d))return {ok:true,id:d.id,status:'voided'}
 const reviewed=names.has('saba_operator_report_review_audit')?await db.prepare(reviewLookupSql).bind(d.id).first():raw
 if(!['pending','rejected'].includes(pendingVoidStatus(reviewed)))fail(409,'گزارش تأییدشده یا دارای سابقه نامعتبر قابل ابطال نیست؛ اصلاح مدیر لازم است')
 const actor=await identity(event,true),actorId=actor.admin?'legacy-admin':'account-'+actor.user.id
 const now=Math.floor(Date.now()/1000)
 await db.batch([db.prepare(voidInsertSql).bind(d.reason,now,actorId,d.id,raw.status,raw.payload),db.prepare(voidUpdateSql).bind(d.id,raw.status,raw.payload,d.reason)])
 const final=await db.prepare(voidLookupSql).bind(d.id).first()
 if(!voidReplay(final,d))fail(409,'وضعیت گزارش تغییر کرده است؛ دوباره بررسی کنید')
 return {ok:true,id:d.id,status:'voided'}
})
