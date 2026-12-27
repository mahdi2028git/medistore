import {requireInternalProduction} from '../../utils/saba-internal-access.js'
import {scopedWorkshop} from '../../../shared/saba-internal-access.mjs'
import {validPlanScope} from '../../../shared/saba-production-settings.mjs'
import {tehranToday} from '../../../shared/saba-survey.mjs'
import {readTargetCalendar,saveTargetCalendar} from '../../utils/saba-target-calendar.js'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
export default defineEventHandler(async event=>{
 const method=getMethod(event),scope=await requireInternalProduction(event),q=getQuery(event),shop=scopedWorkshop(scope,q.workshop),month=q.month
 if(!['GET','PUT'].includes(method))fail(405,'درخواست نامعتبر')
 if(!shop||!validPlanScope(month,shop))fail(400,'ماه یا کارگاه معتبر لازم است')
 const canManage=scope.manager===true&&scope.staffReadOnly!==true
 if(method==='PUT'&&(!canManage||getRequestHeader(event,'origin')!==getRequestURL(event).origin))fail(403,'دسترسی مدیر تولید لازم است')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات در دسترس نیست')
 const today=tehranToday(),state=await readTargetCalendar(db,shop,month,today,canManage)
 if(method==='GET')return state
 const body=await readBody(event)
 const saved=await saveTargetCalendar(db,shop,month,today,body,state)
 if(saved.conflict)fail(409,'هدف یا برنامه تغییر کرده است. اطلاعات را تازه کنید.')
 if(saved.error)fail(400,saved.error)
 return saved.state
})
