import {requireInternalProduction} from '../utils/saba-internal-access.js'
import {scopedWorkshop} from '../../shared/saba-internal-access.mjs'
import {currentImedAdmin} from '../utils/imed-integration'
export default defineEventHandler(async event=>{
 const path=getRequestURL(event).pathname.replace(/\/+$/,'')
 if(['/dashboard/saba-product-targets','/production/targets','/dashboard/saba-hourly-capacity','/production/hourly-capacity','/dashboard/saba-set-capacity-report','/production/set-capacity','/dashboard/saba-production-settings','/production/settings','/dashboard/saba-production-cost','/production/cost','/dashboard/saba-paper-reports','/production/paper-reports','/dashboard/saba-source-evidence','/production/evidence','/dashboard/saba-management','/production/management'].includes(path)){
  const scope=await requireInternalProduction(event)
  if(!scope.manager)throw createError({statusCode:403,statusMessage:'دسترسی مدیر تولید لازم است'})
  return
 }
 if(['/production','/dashboard/production','/surveys','/production/reports','/production/calculator'].includes(path)){
  const scope=await requireInternalProduction(event)
  if(!scopedWorkshop(scope,getQuery(event).workshop))throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})
  if(path==='/production'||path==='/dashboard/production'||path==='/production/calculator')return
  setHeader(event,'cache-control','private, no-store')
  if(await currentImedAdmin(event)){
   event.context.surveyLinks={
    planner:'/production/calculator/',
    first:'/production/capacity-survey?workshop=1',
    second:'/production/capacity-survey?workshop=2',
    month:'/production/capacity-survey?monthly=1'
   }
  }
  return
 }
 if(!['/dashboard/saba-capacity-survey','/production/capacity-survey'].includes(path))return
 setHeader(event,'cache-control','private, no-store')
 if(!(await currentImedAdmin(event)))return sendRedirect(event,'/dashboard',302)
})
