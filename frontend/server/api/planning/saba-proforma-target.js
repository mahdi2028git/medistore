import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {scopedWorkshop} from '../../../shared/saba-internal-access.mjs'
import {validPlanScope} from '../../../shared/saba-production-settings.mjs'
import {tehranToday} from '../../../shared/saba-survey.mjs'
import {normalizeManualTargets} from '../../../shared/saba-product-targets.mjs'
import {documentIdentity,priorProforma} from '../../../shared/saba-proforma-target.mjs'
import {saveProformaTargets} from '../../utils/saba-proforma-target.js'
import {readPlannerGoods} from '../../utils/saba-planner-goods.js'
import {plannerCatalog} from '../../saba/planner-catalog.mjs'
import {sabaGoods} from '../../utils/saba-goods.js'
import {registrationSeed} from '../../utils/registration-seed.js'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 const scope=await requireInternalProduction(event),q=getQuery(event),shop=scopedWorkshop(scope,q.workshop),month=q.month
 if(getMethod(event)!=='POST')fail(405,'درخواست نامعتبر')
 if(!scope.manager||scope.staffReadOnly)fail(403,'دسترسی مدیر تولید لازم است')
 if(getRequestHeader(event,'origin')!==getRequestURL(event).origin)fail(403,'مبدأ نامعتبر است')
 if(!shop||!validPlanScope(month,shop)||month<tehranToday().slice(0,7))fail(400,'ماه یا کارگاه معتبر لازم است')
 const body=await readBody(event)
 if(!body||JSON.stringify(body).length>200000||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0)fail(400,'درخواست نامعتبر است')
 let doc;try{doc=documentIdentity(body.number,body.date)}catch(e){fail(400,e.message)}
 if(doc.date>tehranToday())fail(400,'تاریخ سند نمی‌تواند آینده باشد.')
 if(priorProforma(doc))return {status:'already',month,shop}
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات در دسترس نیست')
 const raw=await readPlannerGoods(db);if(!raw?.length)fail(503,'فهرست کالا در دسترس نیست')
 let addition;try{addition=normalizeManualTargets(body.rows,plannerCatalog(raw,sabaGoods,registrationSeed),month,shop);if(!addition.length||addition.some(r=>r.quantity<=0))throw Error('مقدار افزوده باید مثبت باشد.')}catch(e){fail(400,e.message)}
 let result;try{result=await saveProformaTargets(db,{shop,month,doc,expectedRevision:body.expectedRevision,addition})}catch(e){if(e.message.includes('مجموع هدف')||e.message.includes('واحد هدف'))fail(400,e.message);throw e}
 if(result.status==='duplicate')fail(409,'سند با همین شماره و تاریخ قبلاً ثبت شده است و محتوا متفاوت است.')
 if(result.status==='conflict')fail(409,'هدف‌ها تغییر کرده‌اند؛ نسخه تازه را دریافت کنید.')
 return {...result,month,shop}
})
