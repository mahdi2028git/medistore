import {monthCalendar,spread} from './saba-order-plan.mjs'
import {previousCapacityMonths} from './saba-observed-daily-capacity.mjs'
import {solar} from './saba-survey.mjs'
export function nextTargetMonth(month){const [year,m]=String(month).split('/').map(Number);return m===12?(year+1)+'/01':year+'/'+String(m+1).padStart(2,'0')}
export function rollingProgress(row,dates,today,events,partial=false){
 const actualEvents=(events??[]).filter(e=>String(e.code)===String(row.code)&&e.unit===row.unit&&e.date<=today&&Number.isSafeInteger(e.quantity)&&e.quantity>=0)
 const reportedDays=[...new Set(actualEvents.map(e=>e.date))].sort()
 const actual=actualEvents.length?actualEvents.reduce((n,e)=>n+e.quantity,0):null
 const calendarKnown=Array.isArray(dates),elapsed=(dates??[]).filter(d=>d<today),future=(dates??[]).filter(d=>d>=today)
 const missingDays=elapsed.filter(d=>!reportedDays.includes(d))
 const elapsedGoal=Array.isArray(row.byDay)?row.byDay.filter(d=>d.date<today).reduce((n,d)=>n+d.qty,0):null
 const remaining=Math.max(0,row.quantity-(actual??0)) // upper bound based only on known receipts, not an actual-zero assertion
 const backlog=actual===null||elapsedGoal===null?null:Math.max(0,elapsedGoal-actual)
 return {actual,elapsedGoal,reportedDays,missingDays,remaining,backlog,partial:partial||actual===null||!calendarKnown||missingDays.length>0,daysRemaining:calendarKnown?future.length:null,catchup:remaining===null||!calendarKnown?null:spread(remaining,future)}
}
export function nextRecurringForecast(row,shop,month,today,history){
 const next=nextTargetMonth(month),allowed=new Set(previousCapacityMonths(month)),seen=new Set()
 const matches=(history??[]).filter(h=>String(h.workshop)===String(shop)&&String(h.product_code)===String(row.code)&&h.unit===row.unit&&allowed.has(h.month)&&h.month<today.slice(0,7)&&solar(h.source_as_of)===h.source_as_of&&h.source_as_of<=today&&Number.isSafeInteger(h.ordered_quantity)&&h.ordered_quantity>=0&&!seen.has(h.month)&&seen.add(h.month))
 if(matches.length)return {month:next,quantity:Math.round(matches.reduce((n,h)=>n+h.ordered_quantity,0)/matches.length),source:'historical-orders',months:matches.map(h=>h.month).sort(),asOf:matches.map(h=>h.source_as_of).sort().at(-1)}
 return {month:next,quantity:Number.isSafeInteger(row.manual)&&row.manual>=0?row.manual:null,source:'recurring-scenario',months:[]}
}
// Advisory cut requirement for next month's first three verified workdays only.
// Formula variants must agree on direct cut coefficients; otherwise no assumption.
export function proposedCutBuffer(row,forecast,snapshot){
 if(forecast?.quantity==null||!snapshot)return {status:'unknown',components:[]}
 const cal=monthCalendar(forecast.month+'/01',[],forecast.month+'/01')
 if(!cal.known||!cal.days.length)return {status:'unknown',components:[]}
 const variants=(snapshot.variants??[]).filter(f=>f.productCode===row.code&&f.scope==='whole-product')
 const cutCode=code=>/^2(0[1-9]|1[0-8])\d{4}$/.test(code)
 const rateMap=f=>{
  const batch=Number(f.outputQuantity);if(!Number.isFinite(batch)||batch<=0)return null
  const components=f.materials.filter(m=>cutCode(m.code))
  if(!components.length||components.some(m=>m.unit!=='عدد'||!Number.isFinite(Number(m.quantity))||Number(m.quantity)<=0))return null
  // Only direct cut components. Other production-stage components imply a
  // nested formula that must be resolved by a manager rather than guessed.
  if(f.materials.some(m=>/^[347]\d{6}$/.test(m.code)))return null
  return components.map(m=>({code:m.code,name:m.name,unit:m.unit,rate:Number(m.quantity)/batch})).sort((a,b)=>a.code.localeCompare(b.code))
 }
 const rates=variants.map(rateMap)
 if(!rates.length||rates.some(x=>!x)||rates.some(x=>JSON.stringify(x)!==JSON.stringify(rates[0])))return {status:'unknown',components:[]}
 const days=Math.min(3,cal.days.length),finishedEquivalent=Math.ceil(forecast.quantity/cal.days.length*days)
 return {status:'proposed',days,finishedEquivalent,sourceDate:snapshot.sourceDate,components:rates[0].map(({rate,...c})=>({...c,quantity:Math.ceil(rate*finishedEquivalent)})),stockKnown:false}
}

// Source-separated projection: trust exact final receipts first; when they are
// absent, multiple approved report sources on the same day require review.
export function reconciledRollingEvents(rows,shop,month,today){
 const groups=new Map(),ids=new Map(),invalidIds=new Set();let partial=false
 for(const r of rows??[]){
  if(String(r.workshop)!==shop||r.stage!=='finished'||!['عدد','ست'].includes(r.unit)||r.date?.slice(0,7)!==month||r.date>today)continue
  if(r.source==='history'?r.status!=='recorded':!['website','inbox','google'].includes(r.source)||r.status!=='approved')continue
  if(!r.id||!/^\d{7}$/.test(String(r.code))||solar(r.date)!==r.date||!Number.isSafeInteger(r.quantity)||r.quantity<0){partial=true;continue}
  if(ids.has(r.id)){const x=ids.get(r.id);if(['code','unit','date','source','quantity'].some(k=>x[k]!==r[k])){invalidIds.add(r.id);partial=true}continue}ids.set(r.id,r)
 }
 for(const r of ids.values()){
  if(invalidIds.has(r.id))continue
  const key=[r.code,r.unit,r.date].join('|');if(!groups.has(key))groups.set(key,{code:r.code,unit:r.unit,date:r.date,sources:new Map()})
  const g=groups.get(key);g.sources.set(r.source,(g.sources.get(r.source)??0)+r.quantity)
 }
 const events=[];for(const {sources,...g} of groups.values()){
  const source=sources.has('history')?'history':sources.size===1?sources.keys().next().value:null
  if(!source){partial=true;continue}events.push({...g,quantity:sources.get(source)})
 }
 return {events,partial}
}

// Recurring candidates outside the current baseline: exact eligible products
// only, at least two distinct completed production-order months; not commitments.
export function outsideRecurringForecasts(catalog,stored,shop,month,today,history){
 const taken=new Set((stored??[]).map(r=>String(r.code)+'|'+r.unit)),out=[]
 for(const g of catalog??[]){
  if(!g.eligible||String(g.shop)!==String(shop)||!['عدد','ست'].includes(g.basis)||taken.has(String(g.code)+'|'+g.basis))continue
  const r={code:String(g.code),name:g.name,unit:g.basis},forecast=nextRecurringForecast(r,shop,month,today,history)
  if(forecast.source==='historical-orders'&&forecast.months.length>=2&&forecast.quantity>0)out.push({...r,...forecast})
 }
 return out.sort((a,b)=>a.code.localeCompare(b.code))
}
