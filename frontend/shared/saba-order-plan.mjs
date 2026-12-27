import {digits,solar,monthDates} from './saba-survey.mjs'
import {officialCalendarKnown,isSabaPlanningClosedDay} from './saba-period.mjs'
export function isPlanningHoliday(value){
 const date=solar(value)
 return !!date&&isSabaPlanningClosedDay(date.slice(0,7).replace('/','-'),Number(date.slice(-2)))
}

// Nullable inputs are distinct from an explicitly entered zero.
export function quantity(value,max=1000000){
 if(value==null||digits(value).trim()==='')return null
 const v=digits(value).trim()
 if(!/^\d+$/.test(v))return null
 const n=Number(v)
 return Number.isSafeInteger(n)&&n>=0&&n<=max?n:null
}
export function priorMonth(month){
 const date=solar(digits(month).trim().replace('-','/')+'/01')
 if(!date)return null
 let [y,m]=date.split('/').map(Number)
 if(--m<1){m=12;y--}
 return y+'/'+String(m).padStart(2,'0')
}
export function previousMonths(month,count=3){const out=[];let m=month;for(let i=0;i<count;i++){m=priorMonth(m);if(!m)break;out.push(m)}return out}
export function monthCalendar(start,closed=[],from=start){
 const dates=monthDates(start),first=dates[0],openFrom=solar(from)
 if(!first||!openFrom||!dates.includes(openFrom))return {known:false,days:[],reason:'تاریخ شروع معتبر نیست.'}
 const known=officialCalendarKnown(first.slice(0,7).replace('/','-'))
 const extra=new Set()
 for(const d of closed){const s=solar(d);if(!s||!dates.includes(s))return {known,days:[],reason:'تعطیلی اضافه شرکت باید در همین ماه باشد.'};extra.add(s)}
 const all=dates.filter(d=>!isPlanningHoliday(d)&&!extra.has(d))
 return {known,dates,all,days:known?all.filter(d=>d>=openFrom):[],elapsed:all.filter(d=>d<openFrom),reason:known?'':'تقویم تعطیلات رسمی این سال هنوز تأیید نشده است.'}
}
export function spread(total,days){
 if(!Number.isSafeInteger(total)||total<0||!days.length)return null
 return days.map((date,i)=>({date,qty:Math.floor(total*(i+1)/days.length)-Math.floor(total*i/days.length)}))
}
const present=x=>x!=null&&digits(x).trim()!==''
function historyQty(row,history,days){
 const matches=history.filter(x=>String(x.code)===String(row.code)&&x.unit===row.unit&&Number.isFinite(x.quantity)&&x.quantity>=0&&x.quantity<=1000000)
 const seen=new Set(),available=matches.filter(x=>typeof x.month==='string'&&Number.isInteger(x.workdays)&&x.workdays>0&&x.workdays<=31&&!seen.has(x.month)&&seen.add(x.month))
 if(available.length){const rates=available.map(x=>x.quantity/x.workdays),mean=rates.reduce((a,b)=>a+b,0)/rates.length,raw=Number.isInteger(days)&&days>0?mean*days:null;return {raw,value:raw===null?null:Math.floor(raw),source:'برآورد '+available.length+' ماه دارای سفارش',monthCount:available.length,months:available.map(x=>x.month),dailyMean:mean,records:available.reduce((a,x)=>a+(x.orderCount||0),0),asOf:available.map(x=>x.asOf).filter(Boolean).sort().at(-1)}}
 const found=matches.find(x=>!x.month)
 if(found)return {raw:found.quantity,value:Math.floor(found.quantity),source:'سفارش تولید ماه قبل',records:found.orderCount,asOf:found.asOf}
 const manual=quantity(row.priorManual)
 return manual!==null&&String(row.priorSource||'').trim()?{raw:manual,value:manual,source:'سفارش تولید ماه قبل (ورودی مدیر)'}:null
}
function baseOrderTarget(row,history=[],days){
 const prior=historyQty(row,history,days)
 const regular=quantity(row.regular),special=quantity(row.special)
 if(row.submitted===true){
  if(regular===null||special===null)return {prior,source:'با‌زرگانی ناقص',target:null,reason:'تعداد سفارش مستمر و ویژه را کامل کنید؛ نبود سفارش را صفر بزنید.'}
  const demand=regular+special,stock=quantity(row.freeFinished)
  return {prior,source:'سفارش اعلام‌شده بازرگانی',demand,target:stock===null?demand:Math.max(0,demand-stock),netConfirmed:stock!==null,reason:stock===null?'موجودی آزاد محصول نامعلوم؛ هدف ناخالص است.':''}
 }
 // Draft or partial commercial entry cannot be silently ignored in favour of
 // history. A confirmed zero in each field is a legitimate demand of zero.
 if(present(row.regular)||present(row.special))return {prior,target:null,source:'با‌زرگانی تأیید نشده',reason:'اعداد بازرگانی را تأیید کنید یا هر دو را خالی بگذارید.'}
 if(row.manualBaseline===true)return {prior,target:null,source:'خارج از هدف تعیین‌شده',reason:'سابقه فقط برای بررسی ظرفیت محفوظ است؛ هدف مستمر جدید ایجاد نمی‌شود.'}
 return prior?{prior,source:prior.source,target:prior.value,netConfirmed:false,reason:'برنامه موقت از ماه‌های دارای سفارش تولید؛ ماه بدون داده صفر فرض نشده و سفارش مشتری قطعی نیست.'}:{prior:null,source:'بدون داده',target:null,reason:'سفارش بازرگانی و سفارش تولید ماه قبل موجود نیست.'}
}
export function orderTarget(row,history=[],days){
 const base=baseOrderTarget(row,history,days),manual=quantity(row.manualTarget)
 if(manual===null)return base
 // An explicit management output target is not a customer order. A confirmed net
 // or gross commercial requirement is never reduced; historical forecasts yield.
 const recorded=row.submitted===true&&base.target!==null?base.target:null,program=quantity(row.programDemand,Number.MAX_SAFE_INTEGER)
 const demand=recorded===null?program:program===null?recorded:Math.max(recorded,program)
 return {...base,netConfirmed:program===null?base.netConfirmed:false,manualTarget:manual,commercialTarget:demand,target:row.manualBaseline===true?manual:demand===null?manual:Math.max(manual,demand),manualRisk:demand!==null&&manual<demand,source:'هدف تولید تعیین‌شده',reason:demand!==null&&manual<demand?(row.manualBaseline===true?'هدف پایه ثابت است؛ نیاز سفارش مازاد جداگانه بررسی می‌شود.':'هدف مدیر کمتر از نیاز سفارش تأییدشده است؛ نیاز سفارش حفظ شد.'):row.submitted===true&&base.target===null?'اطلاعات بازرگانی ناقص است؛ هدف مدیر ثبت شده ولی تعهد تحویل معلوم نیست.':'هدف تولید مدیر؛ سفارش مشتری محسوب نمی‌شود.'}
}
export function bufferTarget(row,target,days){
 const daily=target===null||!days?null:target/days
 const lead=quantity(row.lead,365),safety=quantity(row.safety,365),review=quantity(row.review,365)
 const suggestionMin=daily===null||lead===null||safety===null?null:Math.ceil(daily*(lead+safety))
 const suggestionMax=suggestionMin===null||review===null?null:Math.ceil(daily*(lead+safety+review))
 const min=present(row.min)?quantity(row.min):suggestionMin,max=present(row.max)?quantity(row.max):suggestionMax
 if(min===null||max===null||min>max)return {suggestionMin,suggestionMax,min,max,carry:null,reason:'حداقل و حداکثر معتبر برش لازم است.'}
 const carry=present(row.carry)?quantity(row.carry):min
 if(carry===null||carry<min||carry>max)return {suggestionMin,suggestionMax,min,max,carry:null,reason:'ذخیره پایان ماه باید بین حداقل و حداکثر باشد.'}
 return {suggestionMin,suggestionMax,min,max,carry,reason:''}
}
function measuredProgress(actual,days,field){
 const values=days.map(d=>quantity(actual?.[d]?.[field]))
 const reported=values.filter(x=>x!==null)
 return {known:reported.length,total:reported.length?reported.reduce((n,x)=>n+x,0):null,complete:reported.length===days.length}
}
export function receiptCapacityRange(row,receipts,days,confirmedCapacity=null){
 const seen=new Set(),observed=receipts.filter(x=>String(x.code)===String(row.code)&&x.unit===row.unit&&Number.isFinite(x.quantity)&&x.quantity>=0&&Number.isInteger(x.workdays)&&x.workdays>0&&x.workdays<=31&&typeof x.month==='string'&&!seen.has(x.month)&&seen.add(x.month))
 const rates=observed.map(x=>x.quantity/x.workdays),monthCount=rates.length
 if(!monthCount||!days)return {monthCount,minimum:null,maximum:null,dailyMean:null,months:[]}
 const mean=rates.reduce((a,b)=>a+b,0)/monthCount,cap=n=>confirmedCapacity===null?n:Math.min(n,confirmedCapacity)
 return {monthCount,months:observed.map(x=>x.month),dailyMean:mean,minimum:monthCount>=2?cap(Math.floor(Math.min(...rates)*days)):null,maximum:monthCount>=2?cap(Math.floor(Math.max(...rates)*days)):null,source:'رسید تولید مرتبط',provisional:true}
}
export function computeOrderPlan(plan,start,history=[],receipts=[]){
 const cal=monthCalendar(start,plan.closed||[],plan.from||start),days=cal.days
 const seen=new Set()
 const result=[]
 for(const row of plan.rows||[]){
  const code=String(row.code||''),unit=row.unit
  if(!code||seen.has(code)||!['عدد','ست'].includes(unit))continue
  seen.add(code)
  const demand=orderTarget({...row,manualBaseline:plan.manualBaseline===true||row.manualBaseline===true},history,days.length),buffer=bufferTarget(row,demand.target,days.length)
  const opening=quantity(row.openingCut)
  // Cut stock is measured in ready-to-sew equivalent finished units; do not
  // derive set equivalents from individual components or count WIP twice.
  const cut=demand.target===null||opening===null||buffer.carry===null?null:Math.max(0,demand.target+buffer.carry-opening)
  const suggestedCut=cut===null&&demand.target!==null?demand.target:null
  const finishSchedule=spread(demand.target,days),cutSchedule=spread(cut,days),suggestedSchedule=spread(suggestedCut,days)
  const finishCap=quantity(row.finishCap),cutCap=quantity(row.cutCap)
  const confirmed=plan.allocationsConfirmed===true&&row.capacityConfirmed===true&&days.length>0
  const finishCapacity=confirmed&&finishCap!==null?finishCap*days.length:null,cutCapacity=confirmed&&cutCap!==null?cutCap*days.length:null
  const range=receiptCapacityRange(row,receipts,days.length,finishCapacity)
  const byDay=days.map((date,i)=>({date,finish:finishSchedule?.[i].qty??null,cut:cutSchedule?.[i].qty??null,cutSuggested:suggestedSchedule?.[i].qty??null,actualFinish:quantity(row.actual?.[date]?.finish),actualCut:quantity(row.actual?.[date]?.cut)}))
  const lead=quantity(row.lead,365)
  let firstCutShortage=null
  if(opening!==null&&lead!==null&&finishSchedule&&cutSchedule){
   let finishedTarget=0,ready=opening
   for(let i=0;i<days.length;i++){
    finishedTarget+=finishSchedule[i].qty
    if(i>=lead)ready+=cutSchedule[i-lead].qty
    if(finishedTarget>ready){firstCutShortage={date:days[i],qty:finishedTarget-ready};break}
   }
  }
  // Actuals before the currently selected plan start or on a closure are
  // still production. Keep them outside the allocation-day denominator.
  const scheduled=new Set(days),monthPrefix=String(start).slice(0,7)
  const offPlanActual=Object.entries(row.actual??{}).filter(([date])=>solar(date)===date&&date.slice(0,7)===monthPrefix&&!scheduled.has(date)).map(([date,x])=>({date,actualFinish:quantity(x?.finish),actualCut:quantity(x?.cut)})).filter(d=>d.actualFinish!==null||d.actualCut!==null)
  const finished=measuredProgress(row.actual,days,'finish'),cutDone=measuredProgress(row.actual,days,'cut')
  for(const d of offPlanActual){if(d.actualFinish!==null)finished.total=(finished.total??0)+d.actualFinish;if(d.actualCut!==null)cutDone.total=(cutDone.total??0)+d.actualCut}
  const decade=[1,2,3].map(n=>{const part=byDay.filter(d=>Math.min(3,Math.ceil(Number(d.date.slice(-2))/10))===n);return {decade:n,days:part.length,finish:demand.target===null||!days.length?null:part.reduce((s,d)=>s+(d.finish??0),0),cut:cut===null||!days.length?null:part.reduce((s,d)=>s+(d.cut??0),0),cutSuggested:suggestedCut===null||!days.length?null:part.reduce((s,d)=>s+(d.cutSuggested??0),0)}})
  result.push({code,unit,name:row.name,demand,buffer,opening,cut,suggestedCut,range,forecastGap:range.maximum!==null&&demand.target!==null?Math.max(0,demand.target-range.maximum):null,byDay,offPlanActual,finished,cutDone,decade,finishCapacity,cutCapacity,firstCutShortage,
   finishShortfall:finishCapacity===null||demand.target===null?null:Math.max(0,demand.target-finishCapacity),
   cutShortfall:cutCapacity===null||cut===null?null:Math.max(0,cut-cutCapacity),
   readyForReview:cal.known&&days.length>0&&demand.netConfirmed&&opening!==null&&buffer.carry!==null&&finishCapacity!==null&&cutCapacity!==null})
 }
 return {calendar:cal,result}
}
export function progressAsOf(row,asOf){
 const date=solar(asOf)
 const elapsed=date?row.byDay.filter(d=>d.date<=date):[]
 const remaining=date?row.byDay.filter(d=>d.date>date):[]
 const monthTarget=row.demand.target
 const target=monthTarget===null?null:elapsed.reduce((n,d)=>n+(d.finish??0),0)
 const recorded=elapsed.filter(d=>d.actualFinish!==null)
 const extra=date?(row.offPlanActual??[]).filter(d=>d.date<=date&&d.actualFinish!==null):[]
 const actual=recorded.length||extra.length?[...recorded,...extra].reduce((n,d)=>n+d.actualFinish,0):null
 const complete=elapsed.length>0&&recorded.length===elapsed.length
 const currentRate=complete?actual/elapsed.length:null
 const remainingRate=complete&&remaining.length&&monthTarget!==null?Math.ceil(Math.max(0,monthTarget-actual)/remaining.length):null
 const period=Number(date?.slice(-2)),activeDecade=Number.isFinite(period)?Math.min(3,Math.ceil(period/10)):null
 const decade=elapsed.filter(d=>Math.min(3,Math.ceil(Number(d.date.slice(-2))/10))===activeDecade)
 const dKnown=decade.filter(d=>d.actualFinish!==null)
 const dExtra=extra.filter(d=>Math.min(3,Math.ceil(Number(d.date.slice(-2))/10))===activeDecade)
 const dActual=dKnown.length||dExtra.length?[...dKnown,...dExtra].reduce((n,d)=>n+d.actualFinish,0):null
 const dTarget=monthTarget===null?null:decade.reduce((n,d)=>n+(d.finish??0),0)
 return {target,actual,complete,knownDays:recorded.length,elapsedDays:elapsed.length,remainingDays:remaining.length,variance:complete&&target!==null?actual-target:null,
  percent:monthTarget>0&&actual!==null?Math.floor(actual*100/monthTarget):null,
  currentRate,remainingRate,requiredIncrease:remainingRate!==null&&actual>0?Math.ceil((remainingRate*elapsed.length-actual)*100/actual):null,
  activeDecade,decadeActual:dActual,decadeTarget:dTarget,decadeComplete:decade.length>0&&dKnown.length===decade.length,decadeVariance:decade.length&&dKnown.length===decade.length&&dTarget!==null?dActual-dTarget:null}
}
