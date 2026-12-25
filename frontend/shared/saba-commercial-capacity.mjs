import {solar,monthDates} from './saba-survey.mjs'
import {monthCalendar} from './saba-order-plan.mjs'
import {allocateProductionBlocks} from './saba-production-blocks.mjs'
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
 if(!unique(c.recipes,r=>key(r.warehouse,r.code,r.unit))||!c.recipes.every(r=>safeName(r.warehouse)&&validCode(r.code)&&safeName(r.name)&&units.has(r.unit)&&whole(r.unit)&&qty(r.output)&&r.output>0&&typeof r.formulaKey==='string'&&r.formulaKey.length>0&&r.formulaKey.length<=250&&safeName(r.resource)&&qty(r.minimum)&&qty(r.maximum)&&qty(r.dailyTarget)&&r.minimum>0&&r.minimum<=r.dailyTarget&&r.dailyTarget<=r.maximum&&['برش','محصول نیمه‌ساخته','ست','محصول تکی'].includes(r.stage)&&Array.isArray(r.materials)&&r.materials.length>0&&r.materials.length<=60&&unique(r.materials,m=>key(m.warehouse,m.code,m.unit))&&r.materials.every(m=>safeName(m.warehouse)&&validCode(m.code)&&units.has(m.unit)&&finite(m.quantity)&&m.quantity>0)))return false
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
export function computeCommercialCapacity({shop,month,asOf,orders,context,previousAssignments=[],candidate=null,conservative=false}={}){
 const confirmed=normalizeConfirmedDemand(orders,{shop,month}),cal=validDate(asOf)&&monthCalendar(month+'/01',context?.closed||[])
 if(!confirmed||!cal?.known)return {ready:false,reason:'invalid-demand-or-calendar',targets:[],assignments:[]}
 const targets=aggregate(confirmed.filter(r=>r.dueDate.startsWith(month+'/')),r=>r.code+'|'+r.unit)
 const backlog=aggregate(confirmed.filter(r=>!r.dueDate.startsWith(month+'/')),r=>r.code+'|'+r.unit)
 const base={targets,backlog,calendar:cal,confirmedLines:confirmed.length}
 if(!validatePlanningContext(context,{shop,asOf}))return {...base,ready:false,reason:'verified-stock-bom-capacity-actual-required',assignments:[],promise:{unknown:true,maxAcceptable:null,earliestFeasibleDate:null,remainingCapacity:null}}
 const stock=new Map(context.stock.map(s=>[key(s.warehouse,s.code,s.unit),s.free]))
 const recipes=new Map(context.recipes.map(r=>[key(r.warehouse,r.code,r.unit),r]))
 const fulfil=new Map(context.fulfilled.map(r=>[r.id,r.quantity]))
 if(context.fulfilled.some(f=>!confirmed.some(o=>o.id===f.id&&o.quantity>=f.quantity)))return {...base,ready:false,reason:'fulfillment-unmatched',assignments:[]}
 const reserve=new Map(context.buffer.map(r=>[key(r.warehouse,r.code,r.unit),r.quantity]))
 const shortages=[],tasks=[],reservations=[],lineResults=[],reserves=[]
 let seq=0
 function consume(k,amount,purpose,buffer=false){
  if(!stock.has(k))return {used:0,missing:amount,unknown:true}
  const avail=Math.max(0,stock.get(k)-(buffer?0:reserve.get(k)||0))
  const used=Math.min(avail,amount);stock.set(k,Math.max(0,stock.get(k)-used))
  if(used>0)reservations.push({key:k,quantity:used,purpose})
  return {used,missing:amount-used,unknown:false}
 }
 function produce({warehouse,code,unit},need,dueDate,purpose,path=[],isBuffer=false){
  if(need<=1e-8)return {deps:[],ok:true}
  const k=key(warehouse,code,unit)
  if(path.includes(k)){shortages.push({key:k,quantity:need,purpose,reason:'cyclic-bom'});return {deps:[],ok:false}}
  const spent=consume(k,need,purpose,isBuffer)
  if(spent.unknown){shortages.push({key:k,quantity:need,purpose,reason:'stock-not-verified'});return {deps:[],ok:false}}
  if(spent.missing<=1e-8)return {deps:[],ok:true,stock:spent.used}
  const r=recipes.get(k)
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
  tasks.push({id,shop,code:r.code,name:r.name,unit:r.unit,stage:r.stage,remaining:count,resource:r.resource,dailyCapacity:conservative?r.minimum:r.dailyTarget,capacityConfirmed:true,dependencies:[...new Set(deps)],dueDate,purpose})
  return {deps:[id],ok:true,stock:spent.used}
 }
 const active=(candidate?[...confirmed,candidate]:confirmed).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||Number(b.urgent===true)-Number(a.urgent===true)||a.id.localeCompare(b.id))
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
 const block=allocateProductionBlocks({asOf,workingDays:cal.all,tasks,previousAssignments,coverageConfirmed:true})
 const names=new Map(tasks.map(t=>[t.id,t]))
 const assignments=block.assignments.map(a=>({...a,name:names.get(a.id)?.name,purpose:names.get(a.id)?.purpose}))
 const frozen=(block.frozen||[]).filter(a=>a.date.startsWith(month+'/'))
 const late=assignments.filter(a=>a.late)
 const finishable=block.ready&&!shortages.length&&!block.unallocated.length&&!late.length
 return {...base,ready:block.ready,reason:block.reason||'',targets,backlog,lineResults,shortages,reservations,reserves,assignments,frozen,periods:periodRows([...frozen,...assignments],month),unallocated:block.unallocated,late,finishable,stockSource:context.stockSource,bomSource:context.bomSource,capacitySource:context.capacitySource,requireManagerReview:true}
}
export function capacityToPromise(input,candidate){
 const unknown={unknown:true,maxAcceptable:null,earliestFeasibleDate:null,remainingCapacity:null}
 if(!validatePlanningContext(input.context,input)||!candidate||candidate.confirmed!==false||!qty(candidate.quantity)||candidate.quantity===0||!validCode(candidate.code)||!['عدد','ست'].includes(candidate.unit)||!validDate(candidate.dueDate)||candidate.dueDate<input.asOf||!safeName(candidate.name)||!safeName(candidate.id))return unknown
 const base=computeCommercialCapacity({...input,conservative:true})
 if(!base.ready||!base.finishable)return {...unknown,reason:'existing-commitments-or-input-unresolved'}
 const check=(amount,dueDate)=>amount===0?true:computeCommercialCapacity({...input,conservative:true,candidate:{...candidate,quantity:amount,dueDate}}).finishable
 const routes=input.context.recipes.filter(r=>r.code===candidate.code&&r.unit===candidate.unit&&r.stage!=='برش')
 if(routes.length!==1)return {...unknown,reason:'finished-route-unknown'}
 const route=routes[0],opening=input.context.stock.find(r=>r.warehouse===route.warehouse&&r.code===candidate.code&&r.unit===candidate.unit)?.free
 if(opening==null)return {...unknown,reason:'stock-not-verified'}
 const upper=opening+base.calendar.all.filter(d=>d>input.asOf&&d<=candidate.dueDate).length*route.minimum
 let lo=0,hi=Math.min(1000000,upper)
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(check(mid,candidate.dueDate))lo=mid;else hi=mid-1}
 const earliest=base.calendar.all.filter(d=>d>=input.asOf).find(d=>check(candidate.quantity,d))??null
 return {unknown:false,maxAcceptable:Math.min(lo,candidate.quantity),earliestFeasibleDate:earliest,remainingCapacity:lo,requested:candidate.quantity,capacityBounded:upper>1000000&&lo===1000000,reason:'lower-confirmed-rate; maxAcceptable capped at requested quantity; remainingCapacity is incremental for this SKU only',stockSource:input.context.stockSource,bomSource:input.context.bomSource,capacitySource:input.context.capacitySource}
}
