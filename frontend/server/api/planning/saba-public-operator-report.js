import {prepareFinalCutGuard,runFinalCutInsert,finalCutAvailable,finalCutError} from '../../utils/saba-final-cut-guard.js'
import {savedProductionPlan} from '../../utils/saba-production-settings.js'
import {readOperatorBom} from '../../utils/saba-operator-bom.js'
import {tehranToday} from '../../../shared/saba-survey.mjs'
import {workingReportDay,reportVersion} from '../../../shared/saba-operator-report.mjs'
import {schema,indexSql} from '../../../shared/saba-public-daily.mjs'
import {publicOperatorCatalog,parsePublicOperatorReport,publicConsumptionProposal} from '../../../shared/saba-public-operator-report.mjs'
import {issuePublicReportToken,verifyPublicReportToken,publicReportRate} from '../../utils/saba-public-report-security.js'
const fail=(statusCode,message)=>{throw createError({statusCode,message})}
const shops=['1','2']
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','private, no-store');setHeader(event,'X-Robots-Tag','noindex, nofollow');setHeader(event,'Referrer-Policy','no-referrer')
 const method=getMethod(event),env=event.context.cloudflare?.env,db=env?.DB,today=tehranToday(),query=getQuery(event),ip=getRequestHeader(event,'cf-connecting-ip')||'',now=Math.floor(Date.now()/1000)
 if(!db)fail(503,'فرم ثبت گزارش موقتاً در دسترس نیست.')
 if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر.')
 const secret=shop=>env?.['SABA_REPORT_KEY_'+shop+'_HASH']
 const closed=async shop=>(await savedProductionPlan(db,today.slice(0,7),shop))?.plan?.closed??[]
 try{
  if(method==='GET'){
   if(Object.keys(query).some(k=>k!=='workshop')||query.workshop!==undefined&&!shops.includes(query.workshop))fail(400,'کارگاه معتبر نیست.')
   const shop=query.workshop
   if(!await publicReportRate(db,secret(shop??'1'),'config-'+(shop??'calendar'),ip,now,30))fail(429,'لطفاً کمی بعد دوباره تلاش کنید.')
   if(!shop){const list=await Promise.all(shops.map(async w=>({shop:w,working:workingReportDay(today,await closed(w))})));return {today,workshops:list}}
   const working=workingReportDay(today,await closed(shop))
   if(!working)return {today,shop,working:false}
   const token=issuePublicReportToken(secret(shop),shop,today,now);if(!token)fail(503,'فرم ثبت گزارش موقتاً در دسترس نیست.')
   const snapshot=await readOperatorBom(db),catalog=publicOperatorCatalog(snapshot,shop)
   if(!catalog.products.length)fail(503,'فهرست محصولات آماده نیست.')
   return {today,shop,working:true,token,...catalog}
  }
  if(Object.keys(query).length||getRequestHeader(event,'origin')!==getRequestURL(event).origin)fail(403,'مبدأ درخواست معتبر نیست.')
  if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))fail(415,'نوع درخواست معتبر نیست.')
  const declared=getRequestHeader(event,'content-length');if(declared&&(!/^\d+$/.test(declared)||Number(declared)>40960))fail(413,'گزارش بیش از حد بزرگ است.')
  const raw=await readRawBody(event,false);if(!raw||raw.length<2||raw.length>40960||declared&&Number(declared)!==raw.length)fail(413,'اندازه گزارش معتبر نیست.')
  let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{fail(400,'گزارش معتبر نیست.')}
  const isProposal=body&&Object.keys(body).sort().join('|')==='proposal|token|website'
  if(!body||(!isProposal&&Object.keys(body).sort().join('|')!=='report|token|website')||body.website!==''||!shops.includes((isProposal?body.proposal:body.report)?.shop))fail(400,'گزارش معتبر نیست.')
  const shop=(isProposal?body.proposal:body.report).shop
  if(!verifyPublicReportToken(secret(shop),body.token,shop,today,now))fail(403,'فرم منقضی یا نامعتبر است؛ دوباره روز را انتخاب کنید.')
  const daysClosed=await closed(shop);if(!workingReportDay(today,daysClosed))fail(409,'امروز روز کاری این کارگاه نیست.')
  if(isProposal){
   if(!await publicReportRate(db,secret(shop),'proposal-'+shop,ip,now,24))fail(429,'لطفاً مقدار واقعی را دستی وارد کنید.')
   const result=publicConsumptionProposal(body.proposal,{snapshot:await readOperatorBom(db),shop})
   if(!result)fail(400,'محصول و مقدار معتبر لازم است.')
   return result
  }
  const snapshot=await readOperatorBom(db),data=parsePublicOperatorReport(body.report,{snapshot,shop,today,closed:daysClosed})
  if(!data)fail(400,'محصول، مرحله و مقادیر گزارش را بررسی کنید.')
  const {id,...report}=data,submitterScope='public-workshop-'+shop,payload=JSON.stringify({...report,submittedBy:null,submittedVia:'public-form',submitterScope})
  await db.prepare(schema).run();await db.prepare(indexSql).run()
  const prior=await db.prepare('SELECT payload FROM saba_daily_inbox WHERE request_id=?').bind(id).first()
  if(prior){if(prior.payload!==payload)fail(409,'شناسه گزارش معتبر نیست.');return {ok:true,receipt:id,status:'pending'}}
  if(!await publicReportRate(db,secret(shop),'submit-'+shop,ip,now,8))fail(429,'سقف ارسال رسیده است؛ کمی بعد تلاش کنید.')
  const guard=await prepareFinalCutGuard(db,data);if(guard.error)throw finalCutError(guard.error)
  // Atomic per-workshop quota and UUID uniqueness. No actual output or approval write.
  const quota=" AND (SELECT count(*) FROM saba_daily_inbox WHERE received>? AND CASE WHEN json_valid(payload) THEN json_extract(payload,'$.submitterScope') END=?)<?"
  const sql="INSERT INTO saba_daily_inbox(request_id,received,status,payload) SELECT ?,?,'pending',? WHERE 1=1"+quota+quota+" ON CONFLICT(request_id) DO NOTHING"
  const result=await runFinalCutInsert(db,sql,[id,now,payload,now-60,submitterScope,4,now-86400,submitterScope,40],guard,id,payload)
  if(result?.meta?.changes!==1){const again=await db.prepare('SELECT payload FROM saba_daily_inbox WHERE request_id=?').bind(id).first();if(again?.payload===payload)return {ok:true,receipt:id,status:'pending'};if(!again&&guard.items.length&&!await finalCutAvailable(db,guard))throw finalCutError('cut-stock',guard.source.received_date);fail(429,'سقف ارسال رسیده است؛ کمی بعد تلاش کنید.')}
  setResponseStatus(event,202);return {ok:true,receipt:id,status:'pending'}
 }catch(error){if(error?.statusCode)throw error;fail(503,'ثبت گزارش موقتاً ممکن نیست؛ همین گزارش را دوباره امتحان کنید.')}
})
