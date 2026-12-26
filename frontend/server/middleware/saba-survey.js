import {requireInternalProduction} from '../utils/saba-internal-access.js'
import {scopedWorkshop} from '../../shared/saba-internal-access.mjs'
import {currentImedAdmin} from '../utils/imed-integration'
export default defineEventHandler(async event=>{
 const requestURL=getRequestURL(event),path=requestURL.pathname.replace(/\/+$/,'')
 try{
 if(['/dashboard/saba-product-targets','/production/targets','/dashboard/saba-hourly-capacity','/production/hourly-capacity','/dashboard/saba-set-capacity-report','/production/set-capacity','/dashboard/saba-production-settings','/production/settings','/dashboard/saba-production-cost','/production/cost','/dashboard/saba-paper-reports','/production/paper-reports','/dashboard/saba-source-evidence','/production/evidence','/dashboard/saba-operator-report-review','/production/report-review','/dashboard/saba-management','/production/management'].includes(path)){
  const scope=await requireInternalProduction(event)
  if(!scope.manager)throw createError({statusCode:403,statusMessage:'دسترسی مدیر تولید لازم است'})
  return
 }
 // Match the existing private API roles before rendering canonical and legacy pages.
 if(['/production/review','/dashboard/saba-production-review','/production/flow','/dashboard/saba-flow-review','/production/cut-formulas','/dashboard/saba-cut-formulas'].includes(path)){
  const scope=await requireInternalProduction(event)
  if(!scope.manager||scope.admin)throw createError({statusCode:403,statusMessage:'دسترسی مدیر برنامه‌ریزی صبا لازم است'})
  return
 }
 if(['/production/orders','/dashboard/saba-customer-production-orders','/production/capacity-report','/dashboard/saba-capacity-report','/production/team-archive','/dashboard/planning-legacy'].includes(path)){
  setHeader(event,'cache-control','private, no-store')
  if(!(await currentImedAdmin(event)))throw createError({statusCode:403,statusMessage:'دسترسی مدیر لازم است'})
  event.context.internalProductionScope={admin:true,manager:true,allowed:['1','2']}
  return
 }
 if(['/production','/dashboard/production','/surveys','/production/reports','/production/calculator','/production/daily-report','/dashboard/saba-daily-report','/dashboard/saba-cutting-daily'].includes(path)){
  const scope=await requireInternalProduction(event)
  if(!scopedWorkshop(scope,getQuery(event).workshop))throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})
  if(!['/surveys','/production/reports'].includes(path))return
  setHeader(event,'cache-control','private, no-store')
  if(scope.admin){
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
 event.context.internalProductionScope={admin:true,manager:true,allowed:['1','2']}
 }catch(error){
  if(![401,403].includes(Number(error?.statusCode)))throw error
  // Nuxt's independent error renderer may not retain the original request URL.
  // Carry only safe view filters, never credentials or arbitrary redirect URLs.
  const allowed=new Set(['workshop','month','date','source','kind','code','unit','stage','monthly','page','mode','view','model'])
  const q=new URLSearchParams()
  for(const [k,v] of new URLSearchParams(requestURL.search??''))if(allowed.has(k)&&v.length<=160&&!q.has(k))q.set(k,v)
  throw createError({statusCode:Number(error.statusCode),statusMessage:error.statusMessage,data:{productionReturn:path+(q.size?'?'+q.toString():'')}})
 }
})
