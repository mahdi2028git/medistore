import {getRequestHeader} from 'h3'
import {requireInternalProduction} from '../utils/saba-internal-access.js'
import {scopedWorkshop} from '../../shared/saba-internal-access.mjs'
import {currentImedAdmin} from '../utils/imed-integration'
export default defineEventHandler(async event=>{
 const requestURL=getRequestURL(event),path=requestURL.pathname.replace(/\/+$/,'')
 try{
 if(path==='/production/staff'){
  const scope=await requireInternalProduction(event)
  if(!scope.admin&&!scope.staffRoleManager)throw createError({statusCode:403,statusMessage:'دسترسی مدیریت کارکنان تولید لازم است'})
  return
 }
 // Former task-board routes are now a single explicit server redirect. No task data is read.
 if(['/production/team','/dashboard/planning'].includes(path))return sendRedirect(event,'/production/register',302)
 if(['/dashboard/saba-product-targets','/production/targets','/dashboard/saba-hourly-capacity','/production/hourly-capacity','/dashboard/saba-set-capacity-report','/production/set-capacity','/dashboard/saba-production-settings','/production/settings','/dashboard/saba-production-cost','/production/cost','/dashboard/saba-paper-reports','/production/paper-reports','/dashboard/saba-source-evidence','/production/evidence','/dashboard/saba-operator-report-review','/production/report-review','/dashboard/saba-management','/production/management'].includes(path)){
  const scope=await requireInternalProduction(event)
  if(!scope.manager)throw createError({statusCode:403,statusMessage:'دسترسی مدیر تولید لازم است'})
  // Historical report evidence is now in the ordinary report list. Keep the
  // archive and role guard intact, but do not mount a separate review interface.
  if(['/production/paper-reports','/dashboard/saba-paper-reports'].includes(path))return sendRedirect(event,'/production/reports',302)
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
 // The hub itself is public ONLY as a report-entry shell. The private page
 // data APIs and every management/analytics sub-route retain their role checks.
 if(['/production','/dashboard/production'].includes(path)){
  try{const scope=await requireInternalProduction(event);if(!scopedWorkshop(scope,getQuery(event).workshop))throw createError({statusCode:403,statusMessage:'دسترسی کارگاه لازم است'})
   event.context.internalProductionScope=scope;event.context.productionPublicView=false
  }catch(error){if(![401,403].includes(Number(error?.statusCode)))throw error;delete event.context.internalProductionScope;event.context.productionPublicView=true}
  setHeader(event,'cache-control','private, no-store');return
 }
 if(['/surveys','/production/reports','/production/calculator','/production/daily-report','/dashboard/saba-daily-report','/dashboard/saba-cutting-daily'].includes(path)){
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
  const productionReturn=path+(q.size?'?'+q.toString():'')
  const status=Number(error.statusCode)
  // Browser page only: provide a minimal, non-cached sign-in choice without
  // invoking the independent Nuxt error renderer under the Worker CPU cap.
  // Non-HTML callers retain the same fail-closed structured error.
  const accept=typeof getRequestHeader==='function'?getRequestHeader(event,'accept')??'':''
  if(accept.toLowerCase().includes('text/html')&&status===401){
   setHeader(event,'Cache-Control','private, no-store')
   return sendRedirect(event,'/panel-login?production_return='+encodeURIComponent(productionReturn),302)
  }
  if(accept.toLowerCase().includes('text/html')){
   const panelHref=('/panel-login?production_return='+encodeURIComponent(productionReturn)).replaceAll('&','&amp;')
   const body='<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ورود به تولید صبا</title><body style="font:16px/1.8 Tahoma,Arial,sans-serif;color:#254238"><main style="max-width:560px;margin:12vh auto;padding:24px"><h1>ورود به تولید</h1><p>برای مشاهده اطلاعات تولید، با حساب مجاز وارد شوید.</p><p><a style="display:inline-block;background:#17665b;color:white;padding:12px 16px;border-radius:8px;text-decoration:none" href="'+panelHref+'">ورود به پنل</a></p><p><a href="/production">تلاش دوباره</a></p></main></body></html>'
   return new Response(body,{status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'}})
  }
  throw createError({statusCode:status,statusMessage:error.statusMessage,data:{productionReturn}})
 }
})
