import {urgentPriorityDate} from './saba-urgent-target.mjs'
import {solar,monthDates} from './saba-survey.mjs'
import {monthCalendar} from './saba-order-plan.mjs'
import {allocateProductionBlocks} from './saba-production-blocks.mjs'
import {commercialDecisionEvidence} from './saba-commercial-decision.mjs'
const qty=x=>Number.isSafeInteger(x)&&x>=0
const validDate=d=>typeof d==='string'&&solar(d)===d
const validCode=c=>typeof c==='string'&&/^\d{7}$/.test(c)
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const key=(warehouse,code,unit)=>[warehouse,code,unit].join('|')
const unique=(xs,fun)=>new Set(xs.map(fun)).size===xs.length
const finite=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1e9
const units=new Set(['عدد','ست','قطعه','برش','متر','سانتی متر','گرم','کیلوگرم','جفت','بسته','رول'])
const whole=u=>!['متر','سانتی متر','گرم','کیلوگرم'].includes(u)
const equal=(a,b)=>Math.abs(a-b)<1e-8
const safeName=x=>typeof x==='string'&&x.trim().length>0&&x.length<=160&&!x.includes('|')
// Never use an aggregate or undated balance as available stock. Inputs are
// manager-verified warehouse-scoped stock, selected exact BOM, and shared
// work-centre capacity. No sales or stock posting is performed here.
export function validatePlanningContext(c,{shop,asOf}={}){
 if(!c||!validDate(asOf)||c.shop!==shop||c.asOf!==asOf||c.stockAsOf!==asOf||c.actualAsOf!==asOf||c.coverageConfirmed!==true||c.stockConfirmed!==true||c.bomConfirmed!==true||c.capacityConfirmed!==true||c.fulfillmentConfirmed!==true||!safeName(c.stockSource)||!safeName(c.bomSource)||!safeName(c.capacitySource)||!safeName(c.fulfillmentSource)||!Array.isArray(c.stock)||!Array.isArray(c.recipes)||!Array.isArray(c.fulfilled)||!Array.isArray(c.buffer)||!Array.isArray(c.closed)||c.stock.length>3000||c.recipes.length>1000||c.fulfilled.length>2000||c.buffer.length>1000)return false
 if(!unique(c.stock,s=>key(s.warehouse,s.code,s.unit))||!c.stock.every(s=>safeName(s.warehouse)&&validCode(s.code)&&units.has(s.unit)&&finite(s.free)&&(!whole(s.unit)||qty(s.free))))return false
 if(!unique(c.recipes,r=>key(r.warehouse,r.code,r.unit))||!c.recipes.every(r=>safeName(r.warehouse)&&validCode(r.code)&&safeName(r.name)&&units.has(r.unit)&&whole(r.unit)&&qty(r.output)&&r.output>0&&typeof r.formulaKey==='string'&&r.formulaKey.length>0&&r.formulaKey.length<=250&&safeName(r.resource)&&qty(r.minimum)&&qty(r.maximum)&&qty(r.dailyTarget)&&r.minimum>0&&r.minimum<=r.dailyTarget&&r.dailyTarget<=r.maximum&&(r.workerDailyRate===undefined||qty(r.workerDailyRate)&&r.workerDailyRate>0&&r.workerDailyRate<=r.maximum)&&['برش','محصول نیمه‌ساخته','ست','محصول تکی'].includes(r.stage)&&Array.isArray(r.materials)&&r.materials.length>0&&r.materials.length<=60&&unique(r.materials,m=>key(m.warehouse,m.code,m.unit))&&r.materials.every(m=>safeName(m.warehouse)&&validCode(m.code)&&units.has(m.unit)&&finite(m.quantity)&&m.quantity>0&&(m.name===undefined||typeof m.name==='string'&&m.name.length>0&&m.name.length<=250&&!m.name.includes('|')))))return false
 if(c.capacityProducts!==undefined&&(!Array.isArray(c.capacityProducts)||c.capacityProducts.length>1000||!unique(c.capacityProducts,p=>p.code+'|'+p.unit)||!c.capacityProducts.every(p=>validCode(p.code)&&['عدد','ست'].includes(p.unit)&&c.recipes.some(r=>r.code===p.code&&r.unit===p.unit&&r.stage!=='برش'))))return false
 if(!unique(c.fulfilled,r=>r.id)||!c.fulfilled.every(r=>safeName(r.id)&&qty(r.quantity)))return false
 if(!unique(c.buffer,r=>key(r.warehouse,r.code,r.unit))||!c.buffer.every(r=>safeName(r.warehouse)&&validCode(r.code)&&units.has(r.unit)&&whole(r.unit)&&qty(r.quantity)&&c.recipes.some(x=>x.warehouse===r.warehouse&&x.code===r.code&&x.unit===r.unit&&x.stage==='برش')))return false
 return c.closed.every(validDate)&&unique(c.closed,x=>x)
}
export function normalizeConfirmedDemand(rows,{shop,month}={}){
 if(!['1','2'].includes(shop)||!validDate(month+'/01')||!Array.isArray(rows)||rows.length>1000)return null
 const last=monthDates(month+'/01').at(-1)
 if(!last)return null
 const list=[]
 for(const r of rows){
  if(r.confirmed!==true)continue
  if(r.shop!==shop||!safeName(r.id)||!validCode(r.code)||!safeName(r.name)||!['عدد','ست'].includes(r.unit)||!qty(r.quantity)||r.quantity===0||!validDate(r.dueDate)||r.dueDate>last)return null
  list.push({...r})
 }
 if(!unique(list,r=>r.id))return null
 return list.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||Number(b.urgent===true)-Number(a.urgent===true)||a.id.localeCompare(b.id))
}
function aggregate(rows,fn){
 const map=new Map()
 for(const r of rows){const k=fn(r);const p=map.get(k)||{code:r.code,name:r.name,unit:r.unit,quantity:0};p.quantity+=r.quantity;map.set(k,p)}
 return [...map.values()]
}
export function periodRows(assignments,month){
 const rows=assignments.map(a=>({...a,name:a.name||a.code}))
 const grouped=xs=>{const out=new Map();for(const r of xs){const k=[r.code,r.unit,r.stage].join('|'),v=out.get(k)||{code:r.code,name:r.name,unit:r.unit,stage:r.stage,quantity:0,bufferQuantity:0};v.quantity+=r.quantity;if(String(r.purpose).startsWith('buffer:'))v.bufferQuantity+=r.quantity;out.set(k,v)}return [...out.values()]}
 const days=monthDates(month+'/01').map(date=>({date,rows:grouped(rows.filter(r=>r.date===date)).map(r=>({...r,date}))}))
 return {days,decades:[1,2,3].map(decade=>({decade,rows:grouped(rows.filter(r=>Math.min(3,Math.ceil(Number(r.date.slice(-2))/10))===decade))})),month:grouped(rows)}
}
export function computeCommercialCapacity({shop,month,asOf,orders,context,previousAssignments=[],candidate=null,candidates=[],conservative=false,traceRequirements=false,urgentTargets=[]}={}){
 const confirmed=normalizeConfirmedDemand(orders,{shop,month}),cal=validDate(asOf)&&monthCalendar(month+'/01',context?.closed||[])
 if(!confirmed||!cal?.known)return {ready:false,reason:'invalid-demand-or-calendar',targets:[],assignments:[]}
 const targets=aggregate(confirmed.filter(r=>r.dueDate.startsWith(month+'/')),r=>r.code+'|'+r.unit)
 const backlog=aggregate(confirmed.filter(r=>!r.dueDate.startsWith(month+'/')),r=>r.code+'|'+r.unit)
 const base={targets,backlog,calendar:cal,asOf,confirmedLines:confirmed.length}
 if(!validatePlanningContext(context,{shop,asOf}))return {...base,ready:false,reason:'verified-stock-bom-capacity-actual-required',assignments:[],promise:{unknown:true,maxAcceptable:null,earliestFeasibleDate:null,remainingCapacity:null}}
 const stock=new Map(context.stock.map(s=>[key(s.warehouse,s.code,s.unit),s.free]))
 const recipes=new Map(context.recipes.map(r=>[key(r.warehouse,r.code,r.unit),r]))
 const fulfil=new Map(context.fulfilled.map(r=>[r.id,r.quantity]))
 if(context.fulfilled.some(f=>!confirmed.some(o=>o.id===f.id&&o.quantity>=f.quantity)))return {...base,ready:false,reason:'fulfillment-unmatched',assignments:[]}
 const reserve=new Map(context.buffer.map(r=>[key(r.warehouse,r.code,r.unit),r.quantity]))
 const shortages=[],tasks=[],reservations=[],lineResults=[],reserves=[]
 let seq=0
 const requirementMap=new Map();let requirementsIncomplete=false
 function recordRequirement(k,route,inputName,amount,spent,purpose){
  if(!traceRequirements)return;
  const id=purpose+'|'+k,existing=requirementMap.get(id)
  if(!existing&&requirementMap.size>=30000){requirementsIncomplete=true;return}
  const [warehouse,code,unit]=k.split('|'),row=existing||{warehouse,code,unit,name:route?.name||inputName||code,stage:route?.stage||'ورودی بدون مسیر ساخت',purpose,gross:0,stockUsed:0,net:0,known:true};row.gross+=amount;row.stockUsed+=spent.used;row.net+=spent.missing;row.known=row.known&&!spent.unknown;requirementMap.set(id,row)
 }
 function consume(k,amount,purpose,buffer=false){
  if(!stock.has(k))return {used:0,missing:amount,unknown:true}
  const avail=Math.max(0,stock.get(k)-(buffer?0:reserve.get(k)||0))
  const used=Math.min(avail,amount);stock.set(k,Math.max(0,stock.get(k)-used))
  if(used>0)reservations.push({key:k,quantity:used,purpose})
  return {used,missing:amount-used,unknown:false}
 }
 function produce({warehouse,code,unit,name:inputName},need,dueDate,purpose,path=[],isBuffer=false){
  if(need<=1e-8)return {deps:[],ok:true}
  const k=key(warehouse,code,unit)
  if(path.includes(k)){shortages.push({key:k,quantity:need,purpose,reason:'cyclic-bom'});return {deps:[],ok:false}}
  const r=recipes.get(k)
  const spent=consume(k,need,purpose,isBuffer)
  recordRequirement(k,r,inputName,need,spent,purpose)
  if(spent.unknown){shortages.push({key:k,quantity:need,purpose,reason:'stock-not-verified'});return {deps:[],ok:false}}
  if(spent.missing<=1e-8)return {deps:[],ok:true,stock:spent.used}
  if(!r){shortages.push({key:k,quantity:spent.missing,purpose,reason:'missing-material-or-bom'});return {deps:[],ok:false}}
  const count=Math.ceil(spent.missing-1e-8)
  const deps=[];let ok=true
  for(const m of r.materials){
   let q=count*m.quantity/r.output
   if(whole(m.unit))q=Math.ceil(q-1e-8)
   const part=produce(m,q,dueDate,purpose,[...path,k])
   deps.push(...part.deps);ok=ok&&part.ok
  }
  if(!ok)return {deps,ok:false}
  const id='task-'+(++seq)
  tasks.push({id,shop,code:r.code,name:r.name,unit:r.unit,stage:r.stage,remaining:count,resource:r.resource,dailyCapacity:conservative?r.minimum:r.dailyTarget,workerDailyRate:r.workerDailyRate,capacityConfirmed:true,dependencies:[...new Set(deps)],dueDate,purpose})
  return {deps:[id],ok:true,stock:spent.used}
 }
 const proposed=candidates.length?candidates:candidate?[candidate]:[]
 const priority=o=>urgentPriorityDate(o,urgentTargets.filter(r=>cal.all.includes(r.date)),asOf)
 const active=[...confirmed,...proposed].sort((a,b)=>priority(a).localeCompare(priority(b))||Number(b.urgent===true)-Number(a.urgent===true)||a.id.localeCompare(b.id))
 for(const o of active){
  const remaining=o.quantity-(fulfil.get(o.id)||0)
  const choices=context.recipes.filter(r=>r.code===o.code&&r.unit===o.unit&&r.stage!=='برش')
  if(choices.length!==1){shortages.push({code:o.code,quantity:remaining,purpose:o.id,reason:'finished-route-unknown'});lineResults.push({id:o.id,code:o.code,quantity:o.quantity,remaining,ok:false});continue}
  const r=choices[0],result=produce(r,remaining,o.dueDate,o.id)
  lineResults.push({id:o.id,code:o.code,name:o.name,unit:o.unit,quantity:o.quantity,remaining,fulfilled:fulfil.get(o.id)||0,readyStock:result.stock||0,openToProduce:Math.max(0,remaining-(result.stock||0)),ok:result.ok,tasks:result.deps})
 }
 // The cut reserve is separate stock, not commercial demand. Protect existing
 // reserve stock first; replenish only after commercial commitments are assigned.
 for(const b of context.buffer){
  const k=key(b.warehouse,b.code,b.unit),available=stock.get(k)
  const missing=available===undefined?b.quantity:Math.max(0,b.quantity-available)
  if(missing>0){const result=produce(b,b.quantity,cal.dates.at(-1),'buffer:'+k,[],true);reserves.push({...b,missing,ok:result.ok})}
  else reserves.push({...b,missing:0,ok:true})
 }
 const priorityByPurpose=new Map(active.map(o=>[o.id,priority(o)]))
 const prioritized=tasks.map(t=>({...t,priorityDate:priorityByPurpose.get(t.purpose)||t.dueDate}))
 const block=allocateProductionBlocks({asOf,workingDays:cal.all,tasks:prioritized,previousAssignments,coverageConfirmed:true})
 const names=new Map(tasks.map(t=>[t.id,t]))
 const assignments=block.assignments.map(a=>({...a,name:names.get(a.id)?.name,purpose:names.get(a.id)?.purpose,workerDailyRate:names.get(a.id)?.workerDailyRate}))
 const frozen=(block.frozen||[]).filter(a=>a.date.startsWith(month+'/'))
 const late=assignments.filter(a=>a.late)
 const finishable=block.ready&&!shortages.length&&!block.unallocated.length&&!late.length
 const result={...base,ready:block.ready,reason:block.reason||'',targets,backlog,lineResults,shortages,reservations,reserves,assignments,frozen,periods:periodRows([...frozen,...assignments],month),unallocated:block.unallocated.map(a=>({...a,purpose:names.get(a.id)?.purpose})),late,finishable,stockSource:context.stockSource,bomSource:context.bomSource,capacitySource:context.capacitySource,requireManagerReview:true,...(traceRequirements?{requirements:[...requirementMap.values()],requirementsIncomplete}: {})};if(traceRequirements){result.decision=commercialDecisionEvidence(result,active.map(o=>o.id));result.bufferDecision=commercialDecisionEvidence(result,context.buffer.map(b=>'buffer:'+key(b.warehouse,b.code,b.unit)))}return result
}
export function capacityToPromise(input,candidate){
 const unknown={unknown:true,maxAcceptable:null,earliestFeasibleDate:null,remainingCapacity:null}
 if(!validatePlanningContext(input.context,input)||!candidate||candidate.confirmed!==false||!qty(candidate.quantity)||candidate.quantity===0||!validCode(candidate.code)||!['عدد','ست'].includes(candidate.unit)||!validDate(candidate.dueDate)||candidate.dueDate<input.asOf||!safeName(candidate.name)||!safeName(candidate.id))return unknown
 const base=computeCommercialCapacity({...input,conservative:true})
 if(!base.ready||!base.finishable)return {...unknown,reason:'existing-commitments-or-input-unresolved'}
 let inputUnresolved=false
 const check=(amount,dueDate)=>{if(amount===0)return true;const p=computeCommercialCapacity({...input,conservative:true,candidate:{...candidate,quantity:amount,dueDate}});if(!p.ready||p.shortages?.some(s=>['stock-not-verified','cyclic-bom','finished-route-unknown'].includes(s.reason)))inputUnresolved=true;return p.finishable}
 const routes=input.context.recipes.filter(r=>r.code===candidate.code&&r.unit===candidate.unit&&r.stage!=='برش')
 if(routes.length!==1)return {...unknown,reason:'finished-route-unknown'}
 const route=routes[0],opening=input.context.stock.find(r=>r.warehouse===route.warehouse&&r.code===candidate.code&&r.unit===candidate.unit)?.free
 if(opening==null)return {...unknown,reason:'stock-not-verified'}
 const upper=opening+base.calendar.all.filter(d=>d>input.asOf&&d<=candidate.dueDate).length*route.minimum
 let lo=0,hi=Math.min(1000000,upper)
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(check(mid,candidate.dueDate))lo=mid;else hi=mid-1}
 const earliest=base.calendar.all.filter(d=>d>=input.asOf).find(d=>check(candidate.quantity,d))??null
 if(inputUnresolved)return {...unknown,reason:'candidate-input-unresolved'}
 return {unknown:false,maxAcceptable:Math.min(lo,candidate.quantity),earliestFeasibleDate:earliest,remainingCapacity:lo,requested:candidate.quantity,capacityBounded:upper>1000000&&lo===1000000,reason:'lower-confirmed-rate; maxAcceptable capped at requested quantity; remainingCapacity is incremental for this SKU only',stockSource:input.context.stockSource,bomSource:input.context.bomSource,capacitySource:input.context.capacitySource}
}

// Canonical approved inputs: pending candidates are never part of a saved
// demand version. No customer fields or mutable browser timestamps included.
export function commercialDemandVersion(orders){
 if(!Array.isArray(orders))return null
 const rows=orders.filter(o=>o.confirmed===true).map(o=>[o.id,o.shop,o.code,o.unit,o.quantity,o.dueDate,o.urgent===true]).sort((a,b)=>a[0].localeCompare(b[0]))
 return JSON.stringify(rows)
}
export function commercialPlanStatus(saved,orders,asOf){
 if(!saved?.revision)return 'unsaved'
 if(saved.context?.asOf!==asOf||saved.context?.demandVersion!==commercialDemandVersion(orders))return 'stale'
 return 'current'
}
// All candidates are simulated together against a single stock ledger and
// shared resource calendar. If the full cart cannot fit, report a feasible
// subset in the stable cart order, not independent per-line capacities that
// could be incorrectly added together. Bounded for free-tier execution.
export function jointCapacityToPromise(input,candidates){
 const unknown=(reason)=>({unknown:true,reason,fullCartFeasible:null,earliestFeasibleDate:null,lines:(Array.isArray(candidates)?candidates:[]).map(c=>({id:c.id,code:c.code,name:c.name,unit:c.unit,requested:c.quantity,maxAcceptable:null,earliestFeasibleDate:null}))})
 if(!validatePlanningContext(input.context,input)||!Array.isArray(candidates)||!candidates.length||candidates.length>12)return unknown('verified-context-or-cart-required')
 if(!Array.isArray(input.orders)||input.orders.length>150||input.context.recipes.length>300)return unknown('scope-too-large-for-preview')
 if(!unique(candidates,c=>c.id)||candidates.some(c=>c.confirmed!==false||c.shop!==input.shop||!safeName(c.id)||!safeName(c.name)||!validCode(c.code)||!['عدد','ست'].includes(c.unit)||!qty(c.quantity)||c.quantity<=0||!validDate(c.dueDate)||c.dueDate<input.asOf||!c.dueDate.startsWith(input.month+'/')||input.orders.some(o=>o.id===c.id)))return unknown('invalid-candidate')
 const base=computeCommercialCapacity({...input,conservative:true})
 if(!base.ready||!base.finishable)return unknown('existing-commitments-or-input-unresolved')
 for(const c of candidates){const choices=input.context.recipes.filter(r=>r.code===c.code&&r.unit===c.unit&&r.stage!=='برش');if(choices.length!==1||!input.context.stock.some(s=>s.warehouse===choices[0].warehouse&&s.code===c.code&&s.unit===c.unit))return unknown('candidate-route-or-stock-unknown')}
 let simulations=0
 const simulate=(rows,date=null,traceRequirements=false)=>{if(++simulations>40)return null;return computeCommercialCapacity({...input,conservative:true,traceRequirements,candidates:date?rows.map(c=>({...c,dueDate:date})):rows})}
 const full=simulate(candidates,null,true),fullCartFeasible=full.finishable===true
 // Missing data is not a measured zero-capacity result.
 if(full.shortages?.some(s=>['stock-not-verified','cyclic-bom','finished-route-unknown'].includes(s.reason)))return unknown('candidate-input-unresolved')
 const accepted=[]
 if(fullCartFeasible)accepted.push(...candidates)
 else for(const c of candidates){
  let lo=0,hi=c.quantity
  while(lo<hi){const mid=Math.ceil((lo+hi)/2),trial=simulate([...accepted,{...c,quantity:mid}]);if(!trial)return unknown('scope-too-large-for-preview');if(trial.finishable)lo=mid;else hi=mid-1}
  if(lo>0)accepted.push({...c,quantity:lo})
 }
 const firstWorking=base.calendar.all.find(d=>d>=input.asOf)??null
 // The block scheduler places each selected task on its earliest
 // available shared-resource day. Return the actual latest completion of one
 // jointly feasible conservative schedule, not an optimal delivery guarantee.
 const days=base.calendar.all.filter(d=>d>=input.asOf)
 const horizon=fullCartFeasible?full:days.length?simulate(candidates,days.at(-1),true):null
 if(!fullCartFeasible&&days.length&&!horizon)return unknown('scope-too-large-for-preview')
 const earliestPlan=horizon?.finishable?horizon:null
 const partial=fullCartFeasible?full:accepted.length?simulate(accepted,null,true):null
 if(accepted.length&&!partial)return unknown('scope-too-large-for-preview')
 const finish=(p,id)=>{if(!p?.finishable)return null;const dates=p.assignments.filter(a=>a.purpose===id).map(a=>a.date).sort();return dates.at(-1)||firstWorking}
 const allDates=earliestPlan?candidates.map(c=>finish(earliestPlan,c.id)):[],earliest=allDates.length&&allDates.every(Boolean)?allDates.sort().at(-1):null
 return {unknown:false,reason:fullCartFeasible?'':'joint-cart-shortfall',fullCartFeasible,earliestFeasibleDate:earliest,lowerCapacityScenario:true,earliestIsVerifiedScenarioNotOptimal:true,orderPriority:'cart-line-order',requestedDecision:commercialDecisionEvidence(earliestPlan||full,candidates.map(c=>c.id)),acceptedDecision:partial?commercialDecisionEvidence(partial,accepted.map(c=>c.id)):null,lines:candidates.map(c=>({id:c.id,code:c.code,name:c.name,unit:c.unit,requested:c.quantity,maxAcceptable:accepted.find(a=>a.id===c.id)?.quantity??0,earliestFeasibleDate:finish(earliestPlan,c.id),acceptedSubsetCompletionDate:accepted.some(a=>a.id===c.id)?finish(partial,c.id):null}))}
}
// Two workshop contexts may share an initial stock count or resource. Never
// independently promise both if a common constraint is present.
export function contextsIndependent(contexts){
 const seenStock=new Set(),seenResource=new Set()
 for(const c of contexts){if(!c)return false;const keys=new Set(c.stock.map(s=>key(s.warehouse,s.code,s.unit))),resources=new Set(c.recipes.map(r=>r.resource))
  if([...keys].some(k=>seenStock.has(k))||[...resources].some(k=>seenResource.has(k)))return false
  keys.forEach(k=>seenStock.add(k));resources.forEach(k=>seenResource.add(k))
 }
 return true
}
