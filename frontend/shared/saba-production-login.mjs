// Explicit same-origin production pages only. The owner sign-in is the
// existing verified IMED admin session; this is never an authorization grant.
const canonical=new Set(['/production','/production/management','/production/staff','/production/reports','/production/targets','/production/hourly-capacity','/production/set-capacity','/production/settings','/production/cost','/production/paper-reports','/production/evidence','/production/orders','/production/review','/production/flow','/production/cut-formulas','/production/report-review','/production/capacity-report','/production/capacity-survey','/production/daily-report','/production/register','/production/workshop-report','/production/calculator'])
const aliases={'/production/team':'/production/register','/production/team-archive':'/production/register','/dashboard/production':'/production','/surveys':'/production/reports','/dashboard/saba-product-targets':'/production/targets','/dashboard/saba-hourly-capacity':'/production/hourly-capacity','/dashboard/saba-set-capacity-report':'/production/set-capacity','/dashboard/saba-production-settings':'/production/settings','/dashboard/saba-production-cost':'/production/cost','/dashboard/saba-paper-reports':'/production/paper-reports','/dashboard/saba-source-evidence':'/production/evidence','/dashboard/saba-management':'/production/management','/dashboard/saba-customer-production-orders':'/production/orders','/dashboard/saba-production-review':'/production/review','/dashboard/saba-flow-review':'/production/flow','/dashboard/saba-cut-formulas':'/production/cut-formulas','/dashboard/saba-operator-report-review':'/production/report-review','/dashboard/saba-capacity-report':'/production/capacity-report','/dashboard/saba-capacity-survey':'/production/capacity-survey','/dashboard/saba-daily-report':'/production/daily-report','/dashboard/saba-cutting-daily':'/production/daily-report','/dashboard/planning':'/production/register','/dashboard/planning-legacy':'/production/register','/workshop-daily-report':'/production/workshop-report','/dashboard/saba-production-planner':'/production/calculator'}
export function safeProductionReturn(value){
 if(typeof value!=='string'||value.length>1000||!value.startsWith('/')||value.startsWith('//')||value.includes('\\')||/[\u0000-\u001f\u007f]/.test(value))return null
 try{
  const url=new URL(value,'https://meditoos.ir');if(url.origin!=='https://meditoos.ir'||url.username||url.password)return null
  const path=url.pathname.replace(/\/+$/,''),target=aliases[path]??path
  if(!canonical.has(target))return null
  // Only view/filter parameters; never forward credentials, external next
  // URLs, or an operator's fragment/key through the owner login gateway.
  const allowed=new Set(['workshop','month','date','source','kind','code','unit','stage','monthly','page','mode','view','model'])
  const q=new URLSearchParams()
  for(const [k,v] of url.searchParams)if(allowed.has(k)&&v.length<=160&&!q.has(k))q.set(k,v)
  const hash=['#estimate','#calc'].includes(url.hash)?url.hash:''
  return target+(q.size?'?'+q.toString():'')+hash
 }catch{return null}
}
export function productionOwnerLoginHref(input){
 const path=safeProductionReturn(input)
 return '/dashboard?mode=owner'+(path?'&production_return='+encodeURIComponent(path):'')
}
