import {requireInternalProduction} from '../utils/saba-internal-access.js'
import {scopedWorkshop} from '../../shared/saba-internal-access.mjs'
import {currentImedAdmin} from '../utils/imed-integration'
export default defineEventHandler(async event=>{
 const path=getRequestURL(event).pathname.replace(/\/+$/,'')
 if(['/dashboard/saba-product-targets','/dashboard/saba-hourly-capacity','/dashboard/saba-set-capacity-report','/dashboard/saba-production-settings','/dashboard/saba-production-cost','/dashboard/saba-paper-reports','/dashboard/saba-source-evidence','/dashboard/saba-management'].includes(path)){
  const scope=await requireInternalProduction(event)
  if(!scope.manager)throw createError({statusCode:403,statusMessage:'دسترسی مدیر تولید لازم است'})
  return
 }
 if(['/production','/dashboard/production','/surveys'].includes(path)){
  const scope=await requireInternalProduction(event)
  if(!scopedWorkshop(scope,getQuery(event).workshop))throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})
  if(path==='/production'||path==='/dashboard/production')return
  setHeader(event,'cache-control','private, no-store')
  if(await currentImedAdmin(event)){
   event.context.surveyLinks={
    planner:'/dashboard/saba-production-planner/',
    first:'/dashboard/saba-capacity-survey?workshop=1',
    second:'/dashboard/saba-capacity-survey?workshop=2',
    month:'/dashboard/saba-capacity-survey?monthly=1'
   }
  }
  return
 }
 if(!['/dashboard/saba-capacity-survey'].includes(path))return
 setHeader(event,'cache-control','private, no-store')
 if(!(await currentImedAdmin(event)))return sendRedirect(event,'/dashboard',302)
})
