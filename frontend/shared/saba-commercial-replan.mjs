import {solar} from './saba-survey.mjs'

const date=v=>typeof v==='string'&&solar(v)===v
const qty=v=>Number.isSafeInteger(v)&&v>=0
const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const validRows=xs=>Array.isArray(xs)&&xs.every(x=>date(x.date)&&qty(x.quantity))
export function reviseConfirmedProductPlan({code,unit,asOf,workingDays,previousTargets=[],orders=[],fulfilledBefore,fulfilledComplete=false,capacity=null,standardShiftMinutes=null}={}){
 const unavailable=reason=>({ready:false,reason,code,unit})
 if(!code||!['عدد','ست','قطعه','برش'].includes(unit)||!date(asOf)||!Array.isArray(workingDays)||!workingDays.every(date)||new Set(workingDays).size!==workingDays.length||!validRows(previousTargets)||new Set(previousTargets.map(x=>x.date)).size!==previousTargets.length)return unavailable('invalid-input')
 // Only verified order lines in this exact SKU / unit; no inferred attribution or forecast.
 if(!Array.isArray(orders)||!orders.length||!orders.every(o=>o.confirmed===true&&o.code===code&&o.unit===unit&&typeof o.id==='string'&&o.id&&qty(o.quantity)&&o.quantity>0&&date(o.orderDate)&&o.orderDate<=asOf&&date(o.dueDate)&&o.dueDate>=o.orderDate)||new Set(orders.map(o=>o.id)).size!==orders.length)return unavailable('confirmed-orders-required')
 if(!fulfilledComplete||!qty(fulfilledBefore))return unavailable('actual-coverage-required')
 const total=sum(orders.map(o=>o.quantity))
 if(!qty(total))return unavailable('invalid-total')
 const frozen=previousTargets.filter(x=>x.date<=asOf).map(x=>({...x})).sort((a,b)=>a.date.localeCompare(b.date))
 const future=workingDays.filter(d=>d>asOf).sort()
 // A single fungible SKU can credit verified fulfilled quantities earliest-deadline-first.
 // Caller must verify this credit excludes unrelated jobs, opening stock unless allocated, and duplicates.
 let credit=fulfilledBefore,remaining=0
 const demand=orders.slice().sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.id.localeCompare(b.id)).map(o=>{
  const used=Math.min(credit,o.quantity);credit-=used
  const outstanding=o.quantity-used;remaining+=outstanding
  return {id:o.id,dueDate:o.dueDate,quantity:o.quantity,outstanding}
 })
 const outstanding=demand.filter(x=>x.outstanding>0)
 let cumulative=0,requiredPace=0,overdue=0,deadlineImpossible=0
 const schedule=new Map(future.map(d=>[d,0]))
 const deadlines=[]
 for(const o of outstanding){
  cumulative+=o.outstanding
  const available=future.filter(d=>d<=o.dueDate)
  if(!available.length){overdue+=o.outstanding;deadlineImpossible+=o.outstanding;continue}
  requiredPace=Math.max(requiredPace,cumulative/available.length)
  const already=sum(available.map(d=>schedule.get(d)))
  const gap=Math.max(0,cumulative-already)
  for(let i=0;i<available.length;i++){const d=available[i];schedule.set(d,schedule.get(d)+Math.floor(gap*(i+1)/available.length)-Math.floor(gap*i/available.length))}
  deadlines.push({date:o.dueDate,workingDays:available.length,cumulative,requiredPace:Math.ceil(cumulative/available.length)})
 }
 const distributed=sum([...schedule.values()])
 const unscheduled=Math.max(0,remaining-distributed)
 const lower=positive(capacity?.minimum)?capacity.minimum:capacity?.minimum===0?0:null
 const upper=positive(capacity?.maximum)?capacity.maximum:null
 const rangeKnown=lower!==null&&upper!==null&&lower<=upper
 const rate=remaining===0?0:deadlineImpossible||unscheduled?null:Math.ceil(requiredPace)
 const possibleExtraDays=rangeKnown&&rate!==null?Math.max(0,...deadlines.map(d=>Math.ceil(d.cumulative/upper)-d.workingDays)):null
 // Only a scenario using a verified standard shift and the upper observed pace.
 // This is not a guaranteed capacity; actual time/product mix may be nonlinear.
 const minutesKnown=qty(standardShiftMinutes)&&standardShiftMinutes>0&&standardShiftMinutes<=1440
 const extraMinutes=rangeKnown&&minutesKnown&&rate!==null?Math.max(0,Math.ceil(standardShiftMinutes*(rate/upper-1))):null
 const shorterShiftMinutes=rangeKnown&&minutesKnown&&rate!==null&&lower>0&&rate<lower?Math.max(0,Math.floor(standardShiftMinutes*(1-rate/lower))):null
 return {ready:true,code,unit,total,fulfilledBefore,remaining,overdue,unscheduled,frozen,futureTargets:[...schedule].map(([date,quantity])=>({date,quantity})),demand,deadlines,requiredDailyPace:rate,
  capacity:rangeKnown?{lower,upper}:null,scenario:{extraWorkingDays:possibleExtraDays,extraMinutesPerDay:extraMinutes,possibleReducedMinutes:shorterShiftMinutes,provisional:true},reason:deadlineImpossible?'deadline-has-no-workday':unscheduled?'not-fully-scheduled':!rangeKnown?'capacity-unknown':'',requireManagerReview:true}
}
