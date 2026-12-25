import {solar} from './saba-survey.mjs'
import {officialCalendarKnown,isSabaPlanningClosedDay} from './saba-period.mjs'
import {observedHalfMeans} from './saba-observed-daily-capacity.mjs'
const key=r=>r.code+'|'+r.unit
const validDate=d=>typeof d==='string'&&solar(d)===d
const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0
// The existing unified view is intentionally source-separated. A receipt is
// the authoritative recorded warehouse output. Never sum it with independent
// same-day reports. Without a receipt, only an unambiguous single approved
// report source contributes; overlapping live sources require reconciliation.
export function productDailyCapacity(rows,{shop,from,through,closed=[],today=through}={}){
 const fail={records:[],partial:true}
 if(!['1','2'].includes(shop)||!validDate(from)||!validDate(through)||from>through)return fail
 const closures=new Set(closed),byDay=new Map(),ids=new Map(),conflicts=new Set(),uncertainDays=new Set()
 const working=date=>{const month=date.slice(0,7).replace('/','-');return officialCalendarKnown(month)?!isSabaPlanningClosedDay(month,Number(date.slice(-2)))&&!closures.has(date):null}
 const dayKey=r=>r.unit+'|'+r.date
 let partial=false
 for(const r of rows??[]){
  if(!r||String(r.workshop)!==shop||r.stage!=='finished'||!['عدد','ست'].includes(r.unit))continue
  if(!validDate(r.date)||r.date<from||r.date>through||!/^\d{7}$/.test(String(r.code))||!positive(r.quantity)||typeof r.id!=='string'||!r.id){partial=true;continue}
  const knownMonth=r.date.slice(0,7).replace('/','-')
  if(!officialCalendarKnown(knownMonth)&&r.date!==today){partial=true;continue}
  if(!working(r.date)&&r.date!==today)continue
  if(r.source==='history'?r.status!=='recorded':!['website','inbox','google'].includes(r.source)||r.status!=='approved')continue
  if(ids.has(r.id)){const old=ids.get(r.id);if(old.date!==r.date||old.code!==r.code||old.unit!==r.unit||old.quantity!==r.quantity||old.source!==r.source){partial=true;conflicts.add(r.id);uncertainDays.add(dayKey(old));uncertainDays.add(dayKey(r))}continue}
  ids.set(r.id,r)
 }
 for(const r of ids.values()){
  if(conflicts.has(r.id))continue
  const k=[key(r),r.date].join('|');if(!byDay.has(k))byDay.set(k,{code:String(r.code),unit:r.unit,date:r.date,sources:new Map()})
  const d=byDay.get(k);d.sources.set(r.source,(d.sources.get(r.source)??0)+r.quantity)
 }
 const models=new Map(),workshopDays=new Map()
 for(const d of byDay.values()){
  const k=key(d);if(!models.has(k))models.set(k,{code:d.code,unit:d.unit,days:[],sources:new Set(),overlapDays:0,ambiguousDays:0})
  const m=models.get(k)
  let source
  if(d.sources.has('history')){source='history';if(d.sources.size>1)m.overlapDays++}
  else if(d.sources.size===1)source=d.sources.keys().next().value
  else {m.ambiguousDays++;partial=true;uncertainDays.add(dayKey(d));continue}
  const quantity=d.sources.get(source)
  if(working(d.date)){m.days.push({date:d.date,quantity});m.sources.add(source)}
  const day=dayKey(d);workshopDays.set(day,(workshopDays.get(day)??0)+quantity)
 }
 const records=[...models.values()].map(m=>{
  const days=m.days.sort((a,b)=>a.date.localeCompare(b.date)),values=days.map(d=>d.quantity),n=values.length,total=values.reduce((a,b)=>a+b,0),range=observedHalfMeans(values),prior=days.filter(d=>d.date<today)
  return {code:m.code,unit:m.unit,observedDays:n,total:n?total:null,mean:n>=2?total/n:null,priorObservedDays:prior.length,priorMean:prior.length>=2?prior.reduce((sum,d)=>sum+d.quantity,0)/prior.length:null,lower:range.minimum,upper:range.maximum,peak:n>=2?Math.max(...values):null,minimum:n>=2?Math.min(...values):null,first:days[0]?.date??null,last:days.at(-1)?.date??null,sources:[...m.sources],overlapDays:m.overlapDays,ambiguousDays:m.ambiguousDays}
 })
 const historical=[],actual=[]
 for(const unit of ['ست','عدد']){
  const entries=[...workshopDays].filter(([k])=>k.startsWith(unit+'|')).map(([k,quantity])=>({date:k.slice(unit.length+1),quantity})).filter(d=>d.date<today&&working(d.date)&&!uncertainDays.has(unit+'|'+d.date)).sort((a,b)=>a.date.localeCompare(b.date))
  const values=entries.map(d=>d.quantity),n=values.length,total=values.reduce((a,b)=>a+b,0)
  if(n)historical.push({unit,observedDays:n,total,mean:n>=2?total/n:null,first:entries[0].date,last:entries.at(-1).date})
  const k=unit+'|'+today;if(workshopDays.has(k)||uncertainDays.has(k))actual.push({unit,quantity:workshopDays.has(k)?workshopDays.get(k):null,partial:uncertainDays.has(k)})
 }
 return {records,partial,workshopDaily:{date:today,working:validDate(today)?working(today):null,historical,actual,actualPartial:actual.some(r=>r.partial)}}
}
