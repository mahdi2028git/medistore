import {prepareFinalCutGuard,runFinalCutInsert,finalCutAvailable,finalCutError} from '../../utils/saba-final-cut-guard.js'
import {issueReportSession,verifyReportSession,accountDraftContext,capabilityDraftContext,reportSessionCookieName,reportSessionPath} from '../../utils/saba-operator-draft.js'
import {validReportTab} from '../../../shared/saba-operator-draft.mjs'
import {boundedWorkshopSearch} from '../../utils/workshop-semantic-search.mjs'
import {identity} from '../../utils/planning-team.js'
import {savedProductionPlan} from '../../utils/saba-production-settings.js'
import {readOperatorBom} from '../../utils/saba-operator-bom.js'
import {stationAccess} from '../../../shared/saba-cutting.mjs'
import {tehranToday} from '../../../shared/saba-survey.mjs'
import {schema,indexSql} from '../../../shared/saba-public-daily.mjs'
import {parseOperatorReport,reportCatalog,workingReportDay,reportVersion,capabilityWorkshop,selectedReportDay} from '../../../shared/saba-operator-report.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store');setHeader(event,'Referrer-Policy','no-referrer')
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر.')
 if(method==='POST'&&getRequestHeader(event,'origin')!==getRequestURL(event).origin)fail(403,'مبدأ درخواست معتبر نیست.')
 const env=event.context.cloudflare?.env,headerShop=getRequestHeader(event,'x-saba-workshop'),token=getRequestHeader(event,'x-saba-report-key'),tab=getRequestHeader(event,'x-saba-report-tab'),browserSession=getCookie(event,'medisession')??'',today=tehranToday()
 let db,who=null,access,submitterScope,via,role,affiliation
 if(headerShop||token||tab){
  let shop=null
  if(token){shop=await capabilityWorkshop(headerShop,token,env);if(shop&&method==='GET'&&validReportTab(tab)){const cookie=await issueReportSession(env,shop,today,tab,browserSession);if(cookie)setCookie(event,reportSessionCookieName(shop),cookie,{httpOnly:true,secure:true,sameSite:'strict',path:reportSessionPath,maxAge:86400})}}
  else if(['1','2'].includes(headerShop)&&await verifyReportSession(env,headerShop,today,tab,browserSession,getCookie(event,reportSessionCookieName(headerShop))))shop=headerShop
  if(!shop)fail(403,'لینک اختصاصی کارگاه معتبر نیست.');db=env?.DB;access={allowed:[shop]};submitterScope='workshop-link-'+shop;via='workshop-link'
 }
 else{const actor=await identity(event,method==='POST');if(!actor.user?.id)fail(403,'برای ثبت گزارش، حساب فعال کارگاه لازم است.');db=actor.db;who=actor.user.id;role=(await db.prepare('SELECT role FROM planning_daily_roles WHERE user_id=?').bind(who).first())?.role;affiliation=(await db.prepare('SELECT affiliation FROM planning_daily_profiles WHERE user_id=?').bind(who).first())?.affiliation;access=stationAccess(actor,role,affiliation);submitterScope='account-'+who;via='account'}
 if(!db)fail(503,'ذخیره گزارش موقتاً در دسترس نیست.');if(!access.allowed.length)fail(403,'دسترسی ثبت گزارش کارگاه فعال نیست.')
 const q=getQuery(event),selected=selectedReportDay(method==='GET'?q.date:undefined,today)
 if(!selected)fail(400,'تاریخ انتخاب‌شده معتبر نیست.')
 if(method==='GET'&&q.workshop!==undefined&&(!['1','2'].includes(q.workshop)||!access.allowed.includes(q.workshop)))fail(403,'دسترسی به کارگاه انتخاب‌شده مجاز نیست.')
 const calculator=method==='GET'&&q.action==='calculator'
 if(method==='GET'&&q.action!==undefined&&!calculator)fail(400,'درخواست نامعتبر.')
 const semantic=method==='POST'&&q.action==='semantic-search'
 if(method==='POST'&&q.action!==undefined&&!semantic)fail(400,'درخواست نامعتبر.')
 const date=selected.date,allowed=method==='GET'&&q.workshop?[q.workshop]:access.allowed
 const scope=await Promise.all(allowed.map(async shop=>{const saved=await savedProductionPlan(db,date.slice(0,7),shop);const closed=saved?.plan?.closed??[];const working=workingReportDay(date,closed);return {shop,closed,working,canSubmit:selected.mode==='today'&&working}})),active=scope.filter(s=>s.canSubmit).map(s=>s.shop)
 const publicScope=scope.map(({shop,working,canSubmit})=>({shop,working,canSubmit}))
 if(method==='GET'&&q.receipt!==undefined){
  if(typeof q.receipt!=='string'||!/^([a-f0-9]{8})-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(q.receipt)||selected.mode!=='today'||!active.includes(q.workshop))fail(403,'رسید این کارگاه یا تاریخ مجاز نیست.')
  const t=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='saba_daily_inbox'").first();if(!t)return {ok:true,found:false}
  const prior=await db.prepare("SELECT status FROM saba_daily_inbox WHERE request_id=? AND json_valid(payload) AND json_extract(payload,'$.version')=? AND json_extract(payload,'$.submitterScope')=? AND json_extract(payload,'$.date')=? AND CAST(json_extract(payload,'$.shop') AS TEXT)=?").bind(q.receipt,reportVersion,submitterScope,today,q.workshop).first()
  return prior&&['pending','approved','rejected','voided'].includes(prior.status)?{ok:true,found:true,receipt:q.receipt,status:prior.status}:{ok:true,found:false}
 }
 if(method==='GET'&&!calculator&&(selected.mode!=='today'||!active.length))return {date,today,mode:selected.mode,readOnly:true,workshops:publicScope,stations:[],products:[],sourceDate:null}
 if(method==='POST'&&!active.length)fail(409,'امروز روز کاری تأییدشده برای این کارگاه نیست.')
 if(method==='POST'&&(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding')))fail(415,'نوع درخواست معتبر نیست.')
 const declared=getRequestHeader(event,'content-length');if(method==='POST'&&declared&&(!/^\d+$/.test(declared)||Number(declared)>(semantic?512:40960)))fail(413,'گزارش بیش از حد بزرگ است.')
 let snapshot;try{snapshot=await readOperatorBom(db)}catch{fail(503,'فهرست کالا و فرمول‌ها موقتاً قابل دریافت نیست؛ دوباره تلاش کنید.')}
 if(method==='GET'){const catalog=reportCatalog(snapshot,calculator?allowed:active);if(!catalog.products.length)fail(503,'فهرست کالاهای کارگاه آماده نیست.');const draftContext=via==='account'?await accountDraftContext(browserSession,who,role,affiliation,access.allowed,today):await capabilityDraftContext(env,access.allowed[0],today,tab,browserSession);return {date,today,mode:selected.mode,readOnly:selected.mode!=='today'||!active.length,workshops:publicScope,...catalog,draftContext}}
 const raw=await readRawBody(event,false);if(!raw||raw.length<2||raw.length>(semantic?512:40960)||declared&&Number(declared)!==raw.length)fail(413,'اندازه گزارش معتبر نیست.')
 let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{fail(400,'گزارش معتبر نیست.')}
 const shop=scope.find(s=>s.shop===body?.shop);if(!shop||!shop.working)fail(403,'کارگاه یا روز گزارش مجاز نیست.')
 // Read-only search action shares the exact native report identity/working-day gates above.
 // It never reaches report parsing, storage, or review.
 if(semantic)return boundedWorkshopSearch({snapshot,allowed:active,body,db,ai:env?.AI,enabled:env?.MEDITOOS_SEMANTIC_SEARCH_ENABLED})
 const data=parseOperatorReport(body,{today,allowed:active,snapshot,closed:shop.closed});if(!data)fail(400,'محصول، ایستگاه، فرمول و مقادیر گزارش را بررسی کنید.')
 const {id,...report}=data,payload=JSON.stringify({...report,submittedBy:who,submittedVia:via,submitterScope})
 try{
  await db.prepare(schema).run();await db.prepare(indexSql).run()
  const prior=await db.prepare('SELECT status,payload FROM saba_daily_inbox WHERE request_id=?').bind(id).first();if(prior){if(prior.payload!==payload)fail(409,'شناسه گزارش قبلاً استفاده شده است.');return {ok:true,receipt:id,status:prior.status}}
  const guard=await prepareFinalCutGuard(db,data);if(guard.error)throw finalCutError(guard.error)
  const now=Math.floor(Date.now()/1000),gate="EXISTS (SELECT 1 FROM planning_team_members WHERE user_id=? AND state='active') AND (EXISTS (SELECT 1 FROM planning_daily_roles WHERE user_id=? AND role='planning_manager') OR EXISTS (SELECT 1 FROM planning_daily_profiles WHERE user_id=? AND affiliation=?))"
  const quota=" AND (SELECT count(*) FROM saba_daily_inbox WHERE received>? AND CASE WHEN json_valid(payload) THEN json_extract(payload,'$.submitterScope') END=? AND CASE WHEN json_valid(payload) THEN json_extract(payload,'$.version') END=?)<?"
  const sql="INSERT INTO saba_daily_inbox(request_id,received,status,payload) SELECT ?,?,'pending',? WHERE "+(via==='account'?gate:"1=1")+quota+quota+" ON CONFLICT(request_id) DO NOTHING"
  const gateArgs=via==='account'?[who,who,who,'workshop'+data.shop]:[]
  const result=await runFinalCutInsert(db,sql,[id,now,payload,...gateArgs,now-60,submitterScope,reportVersion,10,now-86400,submitterScope,reportVersion,via==='account'?30:100],guard,id,payload)
  if(result?.meta?.changes!==1){const again=await db.prepare('SELECT status,payload FROM saba_daily_inbox WHERE request_id=?').bind(id).first();if(again?.payload===payload)return {ok:true,receipt:id,status:again.status};if(!again&&guard.items.length&&!await finalCutAvailable(db,guard))throw finalCutError('cut-stock',guard.source.received_date);fail(409,'ثبت انجام نشد؛ دسترسی، شناسه و سقف گزارش روزانه را بررسی کنید.')}
  setResponseStatus(event,202);return {ok:true,receipt:id,status:'pending'}
 }catch(error){if(error?.statusCode===409)throw error;fail(503,'ذخیره گزارش تأیید نشد؛ همین گزارش را دوباره امتحان کنید.')}
})
