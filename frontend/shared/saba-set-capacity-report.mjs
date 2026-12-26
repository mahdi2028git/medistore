import {monthCalendar,previousMonths,spread} from './saba-order-plan.mjs'
import {solar} from './saba-survey.mjs'
import {hypotheticalHours,parallelTiming} from './saba-hourly-capacity.mjs'
import {specialMonthTotals} from './saba-urgent-target.mjs'
export const standardSetScope={shop:'1',code:'4010001',unit:'ست'}
export const isStandardSetScope=scope=>scope?.shop===standardSetScope.shop&&scope?.code===standardSetScope.code&&scope?.unit===standardSetScope.unit
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const average=xs=>xs.length?sum(xs)/xs.length:null
const extra=m=>m==='1405/10'?['1405/10/01']:[]
export function setCapacityEvidence(rows,today,month,closed=[]){
 const months=[...previousMonths(month,3).reverse(),month],from=months[0]+'/01',last=monthCalendar(month+'/01',closed).dates?.at(-1),to=last&&last<today?last:today
 const work=new Set(months.flatMap(m=>monthCalendar(m+'/01',[...new Set([...extra(m),...(m===month?closed:[])])]).all??[]))
 const source=rows.filter(r=>solar(r.date)===r.date&&solar(r.sourceAsOf)===r.sourceAsOf&&r.date>=from&&r.date<=to&&r.date<=r.sourceAsOf&&Number.isSafeInteger(r.quantity)&&r.quantity>0)
 const valid=source.filter(r=>work.has(r.date)).sort((a,b)=>a.date.localeCompare(b.date))
 const sorted=valid.map(r=>r.quantity).sort((a,b)=>a-b),mid=Math.floor(sorted.length/2)
 const lower=sorted.slice(0,mid),upper=sorted.slice(Math.ceil(sorted.length/2))
 return {from,to,sourceAsOf:source.map(r=>r.sourceAsOf).sort().at(-1)??null,lastReceipt:source.map(r=>r.date).sort().at(-1)??null,recordedDates:source.length,days:valid.length,excluded:source.length-valid.length,quantity:sum(sorted),mean:average(sorted),lower:average(lower),upper:average(upper),minimum:sorted[0]??null,maximum:sorted.at(-1)??null,median:sorted.length?(sorted[mid]+sorted[Math.floor((sorted.length-1)/2)])/2:null,rows:valid,recorded:source}
}
export const exampleNominal={readyCut:true,efficiency:null,stages:[{stage:'elastic',seconds:25,resources:1},{stage:'sewing',seconds:30,resources:1},{stage:'packing',seconds:45,resources:1}]}
export function setOrderEstimate(quantity,evidence,normalMinutes,scenario,scope=standardSetScope){
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>1000000)return null
 const lower=hypotheticalHours(quantity,evidence?.lower,normalMinutes),mean=hypotheticalHours(quantity,evidence?.mean,normalMinutes)
 const selected=scenario??(isStandardSetScope(scope)?exampleNominal:null)
 const timing=selected?parallelTiming({...selected,quantity}):null
 return {lower:lower?{...lower,days:lower.hours*60/normalMinutes,wholeDays:Math.ceil(lower.hours*60/normalMinutes)}:null,mean:mean?{...mean,days:mean.hours*60/normalMinutes}:null,nominal:timing,nominalExample:!scenario&&!!selected}
}
export function setGoalPeriods({month,today,closed=[],base=null,special=[],evidence,confirmed=null,storefront=null}){
 const calendar=monthCalendar(month+'/01',[...new Set([...extra(month),...closed])]),days=calendar.known?calendar.all:[]
 const split=base==null||!days.length?[]:spread(base,days)??[]
 const slices=[['دهه اول',1,10],['دهه دوم',11,20],['دهه سوم',21,31],['کل ماه',1,31]]
 const positions=(r,a,b)=>r.date.startsWith(month+'/')&&+r.date.slice(-2)>=a&&+r.date.slice(-2)<=b
 const periods=slices.map(([label,a,b])=>{
  const ds=days.filter(date=>positions({date},a,b)),selected=special.filter(r=>positions(r,a,b)),totals=specialMonthTotals(selected),net=sum(totals.map(r=>r.net)),unknown=sum(totals.map(r=>r.unknown)),gross=sum(totals.map(r=>r.gross)),bq=base===null||!calendar.known?null:sum(split.filter(r=>positions(r,a,b)).map(r=>r.qty))
  const receipts=(evidence?.recorded??[]).filter(r=>positions(r,a,b)&&r.date<=today)
  return {label,workdays:calendar.known?ds.length:null,base:bq,specialGross:gross,specialNet:net,specialUnknown:unknown,basePlusNet:bq===null?null:bq+net,actual:receipts.length?sum(receipts.map(r=>r.quantity)):null,actualDays:receipts.length,dedicatedLowerCapacity:evidence?.lower!=null&&calendar.known?Math.floor(ds.length*evidence.lower):null}
 })
 const total=periods.at(-1),orderFloor=confirmed===null||storefront===null?null:confirmed+storefront
 return {periods,calendarKnown:calendar.known,base,confirmed,storefront,orderFloor,monthlyProposed:total.basePlusNet===null?orderFloor:orderFloor===null?total.basePlusNet:Math.max(total.basePlusNet,orderFloor),daily:days.map(date=>({date,base:base===null?null:split.find(r=>r.date===date)?.qty??null,special:special.filter(r=>r.date===date),actual:evidence?.recorded?.find(r=>r.date===date)?.quantity??null}))}
}
