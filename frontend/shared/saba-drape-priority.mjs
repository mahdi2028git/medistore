import {previousCapacityMonths} from './saba-observed-daily-capacity.mjs'
import {solar} from './saba-survey.mjs'
import {rollingProgress} from './saba-rolling-targets.mjs'
import {assignmentAwareSchedule,targetBalance} from './saba-target-calendar.mjs'
import {spread} from './saba-order-plan.mjs'
// Group aggregate of real working-day final drape outputs; never sum SKU means.
export function drapeGroupEvidence(ranges,month,today){
 const prior=previousCapacityMonths(month).filter(m=>m<today.slice(0,7)).reverse()
 const group=new Map()
 for(const r of ranges??[])if(/^304\d{4}$/.test(String(r.code))&&r.unit==='عدد'&&['intermediate','finished'].includes(r.stage))for(const d of r.days??[])if(solar(d.date)===d.date&&d.date<=today&&Number.isFinite(d.quantity)&&d.quantity>=0){group.set(d.date,(group.get(d.date)??0)+d.quantity)}
 for(const m of prior){
  const values=[...group].filter(([date])=>date.startsWith(m+'/')).map(([,q])=>q);if(values.length<2)continue
  const total=values.reduce((n,q)=>n+q,0),daily=Math.floor(total/values.length)
  if(daily>0)return {month:m,days:values.length,total,daily}
 }
 return null
}
// Proposal only: allocate first available workdays up to observed group mean.
// Manual day assignments reserve their exact future quantity; do not silently
// override or add to the same SKU/day. Actual records remain separate.
function knownTargetActual(row,days,today,events){if(row.held||row.planningOnly)return null;const p=rollingProgress(row,days,today,events,true);return p.actual!==null?p.actual:Number.isSafeInteger(row.actual)&&row.actual>=0?row.actual:null}
export function drapePrioritySchedule({rows,days,today,month,shop,evidence,progressEvents=[],assignedRows=[]}={}){
 if(String(shop)!=='1'||month!==today?.slice(0,7)||!Array.isArray(days)||!Number.isSafeInteger(evidence?.daily)||evidence.daily<=0)return null
 const future=days.filter(d=>d>=today&&d.startsWith(month+'/')).sort(),allowed=new Set(future)
 const models=(rows??[]).filter(r=>r.unit==='عدد'&&/^304\d{4}$/.test(String(r.code))&&Number.isSafeInteger(r.quantity)&&r.quantity>=0).map(r=>{const actual=knownTargetActual(r,days,today,progressEvents),remaining=Math.max(0,r.quantity-(actual??0));return {code:String(r.code),name:r.name,unit:r.unit,held:!!(r.held||r.planningOnly),remaining,knownActual:actual,planned:[],left:remaining,manualConflict:false}})
 if(!models.length)return null
 const manual=new Map(),seen=new Set();let conflict=false
 for(const a of assignedRows??[]){
  const r=models.find(x=>x.code===String(a.code)&&x.unit===a.unit);if(!r||!allowed.has(a.date)||!Number.isSafeInteger(a.quantity)||a.quantity<=0)continue
  const key=a.code+'|'+a.unit+'|'+a.date;if(seen.has(key)){conflict=true;continue}seen.add(key)
  r.planned.push({date:a.date,qty:a.quantity,manual:true});r.left-=a.quantity;manual.set(a.date,(manual.get(a.date)??0)+a.quantity)
 }
 for(const r of models)if(r.left<0){r.manualConflict=true;r.left=0;conflict=true}
 models.sort((a,b)=>b.left-a.left||a.code.localeCompare(b.code))
 for(const date of future){
  let free=Math.max(0,evidence.daily-(manual.get(date)??0));if((manual.get(date)??0)>evidence.daily)conflict=true
  for(const r of models){
   if(!free)break
   if(r.left<=0||r.planned.some(d=>d.date===date))continue
   const qty=Math.min(r.left,free);r.planned.push({date,qty,manual:false});r.left-=qty;free-=qty
  }
 }
 const remaining=models.reduce((n,r)=>n+r.remaining,0),unallocated=models.reduce((n,r)=>n+r.left,0)
 const daily=future.map(date=>({date,qty:models.reduce((n,r)=>n+(r.planned.find(d=>d.date===date)?.qty??0),0),manual:manual.get(date)??0}))
 const firstDecade=daily.filter(d=>Number(d.date.slice(-2))<=10).reduce((n,d)=>n+d.qty,0)
 const spill=daily.filter(d=>Number(d.date.slice(-2))>10).reduce((n,d)=>n+d.qty,0)
 return {evidence,remaining,unallocated,firstDecade,spill,conflict,daily,models:models.map(({left,...r})=>({...r,unallocated:left,planned:future.map(date=>r.planned.find(d=>d.date===date)??{date,qty:0,manual:false})}))}
}

// All advice shares board's assignment-aware helper. A saved/manual day is
// exact, and any unassigned remainder spreads over other future working days.
export function advisoryTargetSchedule({rows=[],days,today,month,shop,evidence,progressEvents=[],assignedRows=[]}={}){
 if(!Array.isArray(days))return {drape:null,rows:[],conflict:false}
 const drape=drapePrioritySchedule({rows,days,today,month,shop,evidence,progressEvents,assignedRows})
 const future=days.filter(d=>d>=today&&d.startsWith(month+'/')).sort(),plans=[];let conflict=!!drape?.conflict
 for(const r of rows){
  if(!['عدد','ست'].includes(r.unit)||!Number.isSafeInteger(r.quantity)||r.quantity<0)continue
  const actual=knownTargetActual(r,days,today,progressEvents),target={...r,actual},m=drape?.models.find(x=>x.code===String(r.code)&&x.unit===r.unit)
  if(m){plans.push({...target,priority:true,byDay:m.planned.map(d=>({...d,assigned:d.manual})),unallocated:m.unallocated,conflict:m.manualConflict});continue}
  const manual=assignmentAwareSchedule(target,days,today,assignedRows),balance=targetBalance(target,assignedRows,today)
  conflict||=!!manual?.overAllocated||!!manual?.notPlaced
  const byDay=manual?.byDay??(spread(balance.ceiling,future)??[]).map(d=>({...d,assigned:false}))
  plans.push({...target,priority:false,byDay,unallocated:manual?.notPlaced??(future.length?0:balance.unallocated),conflict:!!manual?.overAllocated||!!manual?.notPlaced})
 }
 return {drape,rows:plans,conflict}
}
