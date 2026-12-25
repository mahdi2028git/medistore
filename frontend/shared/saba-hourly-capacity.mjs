import {solar} from './saba-survey.mjs'
import {monthCalendar,previousMonths} from './saba-order-plan.mjs'
const positive=n=>typeof n==='number'&&Number.isFinite(n)&&n>0
export const hourlyStages=['cut','intermediate','finished']
export function hourlyScope(shop,month,code,unit,stage){
 return ['1','2'].includes(shop)&&typeof month==='string'&&solar(month+'/01')===month+'/01'&&typeof code==='string'&&/^\d{7}$/.test(code)&&['عدد','ست','قطعه','برش'].includes(unit)&&hourlyStages.includes(stage)
}
export function observedHourlyRates(receipts,observations){
 const byDate=new Map(observations.map(o=>[o.date,o]))
 let quantity=0,minutes=0,matched=0,mismatched=0
 for(const r of receipts){const o=byDate.get(r.date);if(!o)continue
  if(!Number.isSafeInteger(r.quantity)||r.quantity<=0||o.quantity!==r.quantity||!Number.isSafeInteger(o.minutes)||o.minutes<=0||o.minutes>1440){mismatched++;continue}
  quantity+=r.quantity;minutes+=o.minutes;matched++
 }
 return {matched,mismatched,quantity,minutes,rate:matched>=2&&minutes>0?quantity*60/minutes:null}
}
export function receiptDaySummary(rows,month){
 const prior=previousMonths(month,3),working=new Set(prior.flatMap(m=>monthCalendar(m+'/01',m==='1405/10'?['1405/10/01']:[]).all||[]))
 const valid=rows.filter(r=>working.has(r.date)&&Number.isSafeInteger(r.quantity)&&r.quantity>0)
 const sorted=valid.map(r=>r.quantity).sort((a,b)=>a-b),total=sorted.reduce((a,b)=>a+b,0)
 const lower=sorted.slice(0,Math.floor(sorted.length/2))
 return {days:valid.length,quantity:total,mean:valid.length?total/valid.length:null,minimum:sorted[0]??null,maximum:sorted.at(-1)??null,lowerMean:lower.length?lower.reduce((a,b)=>a+b,0)/lower.length:null,rows:valid}
}
export function hypotheticalHours(quantity,mean,productiveMinutes){
 if(!positive(quantity)||!positive(mean)||!positive(productiveMinutes)||productiveMinutes>1440)return null
 const perHour=mean*60/productiveMinutes
 return {perHour,hours:quantity/perHour}
}
// Distinct stages operate concurrently; labor content is not wall time.
// No efficiency default: explicitly chosen productive fraction is required for
// an adjusted scenario. This never reserves resources or promises delivery.
export function parallelTiming({quantity,stages,readyCut,efficiency}={}){
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>1000000||typeof readyCut!=='boolean'||!Array.isArray(stages))return null
 const expected=readyCut?['elastic','sewing','packing']:['cut','elastic','sewing','packing']
 if(stages.length!==expected.length||stages.some((s,i)=>s.stage!==expected[i]||!positive(s.seconds)||s.seconds>86400||!Number.isSafeInteger(s.resources)||s.resources<1||s.resources>100))return null
 const nominal=Math.min(...stages.map(s=>s.resources*3600/s.seconds)),firstPieceSeconds=stages.reduce((s,x)=>s+x.seconds,0),workMinutes=quantity*firstPieceSeconds/60
 // Ideal pipeline approximation, not an exact multi-server schedule.
 const idealHours=firstPieceSeconds/3600+(quantity-1)/nominal
 const e=positive(efficiency)&&efficiency<=100?efficiency/100:null
 return {nominalPerHour:nominal,laborEquivalentPerHour:3600/firstPieceSeconds,idealHours,workMinutes,adjustedPerHour:e===null?null:nominal*e,adjustedHours:e===null?null:idealHours/e,assumption:'parallel-scenario-not-readiness'}
}
