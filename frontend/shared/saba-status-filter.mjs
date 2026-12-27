import {solar} from './saba-survey.mjs'
import {isPlanningHoliday} from './saba-order-plan.mjs'
import {targetCalendarDays} from './saba-target-calendar.mjs'
import {advisoryTargetSchedule} from './saba-drape-priority.mjs'
import {aggregateObservedCapacity,aggregateObservedPeriodCapacity} from './saba-observed-daily-capacity.mjs'
export function statusWorkshops(allowed,selection,current){
 const valid=[...new Set((allowed??[]).map(String).filter(x=>['1','2'].includes(x)))]
 if(selection==='all'&&valid.length>1)return valid
 if(valid.includes(String(selection)))return [String(selection)]
 return valid.includes(String(current))?[String(current)]:[]
}
// Snapshot is already scoped by the server. Keep workshop in the key so
// independent outputs on the same day are additive; duplicates are not.
export function statusSnapshotRows(snapshot,shops){
 const map=new Map(),bad=new Set()
 for(const d of snapshot?.rows??[]){
  const shop=String(d.workshop)
  if(!shops.includes(shop)||solar(d.date)!==d.date)continue
  for(const a of d.actualTotals??[]){
   if(!['cut','intermediate','set','finished'].includes(a.stage)||typeof a.unit!=='string'||!Number.isFinite(a.quantity)||a.quantity<0)continue
   const key=[shop,d.date,a.stage,a.unit].join('|'),prior=map.get(key)
   const r={workshop:shop,code:shop,date:d.date,stage:a.stage,unit:a.unit,quantity:a.quantity,source:'history',status:'recorded'}
   if(prior&&prior.quantity!==r.quantity)bad.add(key);else map.set(key,r)
  }
 }
 return [...map].filter(([key])=>!bad.has(key)).map(([,r])=>r)
}
export function statusSnapshotRanges(rows,shop){
 const groups=new Map()
 for(const r of rows)if(r.workshop===shop&&!isPlanningHoliday(r.date)){
  const key=r.stage+'|'+r.unit
  if(!groups.has(key))groups.set(key,{stage:r.stage,unit:r.unit,days:[]})
  groups.get(key).days.push({date:r.date,quantity:r.quantity})
 }
 return [...groups.values()]
}
export function combinedStatusCapacity(rows,shops,stage,date,today,month,scope){
 if(!shops.length)return []
 const per=shops.map(shop=>{
  const ranges=statusSnapshotRanges(rows,shop)
  return scope==='day'?aggregateObservedCapacity(ranges,stage,date,today):aggregateObservedPeriodCapacity(ranges,stage,date,today,month,scope)
 })
 const units=[...new Set(per.flatMap(xs=>xs.map(x=>x.unit)))]
 return units.map(unit=>{
  const parts=per.map(xs=>xs.find(x=>x.unit===unit)),known=parts.every(p=>p&&Number.isFinite(p.minimum)&&Number.isFinite(p.maximum))
  return {unit,minimum:known?parts.reduce((n,p)=>n+p.minimum,0):null,maximum:known?parts.reduce((n,p)=>n+p.maximum,0):null,partial:!known}
 })
}
export function exactStatusDay(date,today){
 if(!date||solar(date)!==date)return null
 return {from:date,to:date,asOf:date<=today?date:null,title:'وضعیت روز انتخابی'}
}

// Existing monthly goals and saved day assignments from the narrowly scoped
// calendar endpoint. Never use a final-product goal as a cut-material goal.
export function statusTargetMetrics(states,shops,stage,period,scope,today){
 if(!period||stage==='cut')return []
 const buckets=new Map(),missingShop=shops.some(shop=>!states?.[shop])
 const put=(unit,qty,elapsed,complete,provisional)=>{const x=buckets.get(unit)??{unit,total:0,elapsed:0,known:0,elapsedKnown:0,complete:true,provisional:false};if(qty!==null){x.total+=qty;x.known++}else x.complete=false;if(elapsed!==null){x.elapsed+=elapsed;x.elapsedKnown++}x.complete&&=complete;x.provisional||=provisional;buckets.set(unit,x)}
 for(const shop of shops){
  const state=states?.[shop];if(!state)continue
  const exact=state.targetRevision>0,rows=exact?state.targets??[]:state.proposedTargets??[]
  const eligible=rows.filter(r=>(r.unit==='ست'?'set':r.unit==='عدد'?(shop==='1'?'intermediate':'finished'):null)===stage)
  if(!eligible.length)continue
  const working=targetCalendarDays(state.month,state.closed,today).working
  const plan=advisoryTargetSchedule({rows,days:working,today,month:state.month,shop,evidence:state.drapeEvidence,progressEvents:state.actualEvents??[],assignedRows:state.rows??[]})
  for(const r of eligible){
   const planned=plan.rows.find(a=>a.code===r.code&&a.unit===r.unit)?.byDay??[]
   const inPeriod=working.filter(d=>d>=period.from&&d<=period.to)
   const past=state.rows?.filter(a=>a.code===r.code&&a.unit===r.unit&&a.date<today&&a.date>=period.from&&a.date<=period.to)??[]
   const future=planned.filter(a=>a.date>=period.from&&a.date<=period.to)
   const amounts=[...past.map(a=>({date:a.date,qty:a.quantity,assigned:true})),...future]
   const elapsed=period.asOf?amounts.filter(a=>a.date<=period.asOf):[]
   if(scope==='month'&&exact){put(r.unit,r.quantity,elapsed.length?elapsed.reduce((n,a)=>n+a.qty,0):null,true,!!r.planningOnly);continue}
   if(!inPeriod.length||(!amounts.length&&inPeriod.some(d=>d<today))){put(r.unit,null,null,false,true);continue}
   put(r.unit,amounts.reduce((n,a)=>n+a.qty,0),elapsed.length?elapsed.reduce((n,a)=>n+a.qty,0):null,!inPeriod.some(d=>d<today&&!past.some(a=>a.date===d)),!exact||!!r.planningOnly||future.some(a=>!a.assigned))
  }
 }
 return [...buckets.values()].map(x=>({unit:x.unit,target:{total:x.known?x.total:null,known:x.known,complete:x.complete&&!missingShop&&x.known>0},targetElapsed:{total:x.elapsedKnown?x.elapsed:null,known:x.elapsedKnown,complete:false},provisional:x.provisional}))
}
export function attachStatusGoals(actual,goals){
 const missing=()=>({total:null,known:0,complete:false}),map=new Map((actual??[]).map(r=>[r.unit,r]))
 for(const g of goals??[]){const old=map.get(g.unit);map.set(g.unit,{unit:g.unit,target:g.target,targetElapsed:g.targetElapsed,actual:old?.actual??missing(),provisional:g.provisional,complete:false,variance:null,remaining:null})}
 return [...map.values()]
}
