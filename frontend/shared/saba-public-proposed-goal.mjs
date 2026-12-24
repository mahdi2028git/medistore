import {aggregateObservedCapacity,aggregateObservedPeriodCapacity} from './saba-observed-daily-capacity.mjs'
// Current public view only: historical actual receipts and capacity ranges are
// already sanitized and scoped to the selected workshop. This is not a confirmed
// commercial target or a guaranteed output. Never impute unreported dates.
export function capacityUpperTarget(minimum,maximum){
 return typeof minimum==='number'&&Number.isFinite(minimum)&&minimum>=0&&typeof maximum==='number'&&Number.isFinite(maximum)&&maximum>=minimum?Math.round(maximum):null
}
export function publicProposedMetrics(month,stage,from,to,asOf,today,workingDays,ranges,actualMetrics=[],scope='day'){
 if(typeof today!=='string'||month!==today.slice(0,7)||!Array.isArray(workingDays)||from>to)return actualMetrics
 const days=[...new Set(workingDays.filter(d=>typeof d==='string'&&d.slice(0,7)===month&&d>=from&&d<=to))]
 if(!days.length)return actualMetrics
 const elapsed=asOf?days.filter(d=>d<=asOf):[]
 const missing=()=>({total:null,known:0,complete:false})
 const rows=new Map(actualMetrics.map(r=>[r.unit,r]))
 const caps=scope==='day'?aggregateObservedCapacity(ranges,stage,from,today):aggregateObservedPeriodCapacity(ranges,stage,from,today,month,scope)
 for(const cap of caps){
  const total=capacityUpperTarget(cap.minimum,cap.maximum)
  if(total===null)continue
  const prev=rows.get(cap.unit)
  // Period upper-half mean is a period total. Elapsed distribution is only an estimate,
  // not a verified target or a measure of completed reporting.
  const elapsedTarget=scope==='day'?elapsed.length?total:0:Math.floor(total*elapsed.length/days.length)
  rows.set(cap.unit,{unit:cap.unit,target:{total,known:days.length,complete:true},targetElapsed:{total:elapsedTarget,known:elapsed.length,complete:true},actual:prev?.actual??missing(),provisional:true,complete:false,variance:null,remaining:null})
 }
 return [...rows.values()]
}

// Daily UI derives the proposed value directly from the capacity already shown.
// The caller supplies closure/history flags; do not overwrite existing goals
// (including a confirmed zero or an incomplete-stock commercial target).
export function dailyCapacityTargets(capacities,existing=[],{closed=false,historical=false,elapsed=false}={}){
 if(closed||historical)return existing
 const rows=new Map(existing.map(r=>[r.unit,r]))
 for(const c of capacities??[]){
  const total=capacityUpperTarget(c.minimum,c.maximum),prev=rows.get(c.unit)
  if(total===null||prev?.target?.total!=null)continue
  rows.set(c.unit,{unit:c.unit,target:{total,known:1,complete:true},targetElapsed:{total:elapsed?total:0,known:elapsed?1:0,complete:true},actual:prev?.actual??{total:null,known:0,complete:false},provisional:true,complete:false,variance:null,remaining:null})
 }
 return [...rows.values()]
}
