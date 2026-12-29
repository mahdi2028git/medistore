import {requireSabaPlanningManager} from '../../utils/saba-internal-access.js'
import {tehranToday} from '../../../shared/saba-survey.mjs'
import {reportOwnerKey,parseOwnerAction} from '../../../shared/saba-report-owner.mjs'
import {ownerReportDetail,ownerDetailResponse,mutateOwnerReport} from '../../utils/saba-report-owner.js'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر')
 const scope=await requireSabaPlanningManager(event,method==='POST')
 if(scope.admin!==true)fail(403,'دسترسی مالک اصلی لازم است')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات در دسترس نیست')
 const today=tehranToday();let input
 if(method==='GET'){
  const q=getQuery(event);input={source:q.source,id:q.id,shop:q.shop||null,date:q.date||null}
  if(!reportOwnerKey(input)||input.shop!==null&&!scope.allowed.includes(input.shop))fail(400,'گزارش معتبر لازم است')
 }else{
  if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(getRequestHeader(event,'content-type')||'')||getRequestHeader(event,'content-encoding'))fail(415,'نوع درخواست معتبر نیست')
  const length=getRequestHeader(event,'content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>64000))fail(413,'درخواست بیش از حد بزرگ است')
  const raw=await readRawBody(event,false);if(!raw||raw.length>64000||length&&Number(length)!==raw.length)fail(413,'اندازه درخواست معتبر نیست')
  try{input=parseOwnerAction(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)),today)}catch{}
  if(!input||input.action==='delete'||input.shop!==null&&!scope.allowed.includes(input.shop))fail(400,'مقدار یا دلیل تغییر نامعتبر است')
 }
 const detail=await ownerReportDetail(db,input,scope,today)
 if(!detail)fail(404,'گزارش معتبر یافت نشد')
 if(detail.conflict)fail(409,'سابقه گزارش تغییر کرده؛ دوباره بررسی کنید')
 if(method==='GET')return ownerDetailResponse(detail)
 const result=await mutateOwnerReport(db,detail,input,'legacy-admin',today)
 if(result?.invalid)fail(400,'مقادیر گزارش را بررسی کنید')
 if(result?.cannotEdit)fail(409,'فرمول یا منبع گزارش تغییر کرده؛ دوباره بارگیری کنید')
 if(!result)fail(409,'گزارش همزمان تغییر کرده؛ دوباره تلاش کنید')
 return result
})
