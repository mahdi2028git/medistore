import {monthDates,solar} from './saba-survey.mjs'
import {sabaWeekday,isOfficialHoliday,isSabaClosedDay,officialCalendarKnown} from './saba-period.mjs'
import {quantity} from './saba-order-plan.mjs'
const units=['عدد','ست']
const same=(a,b)=>String(a.code)===String(b.code)&&a.unit===b.unit
function sum(xs){const known=xs.filter(x=>x!==null);return {total:known.length?known.reduce((n,x)=>n+x,0):null,known:known.length,count:xs.length,complete:known.length>0&&known.length===xs.length}}
export function calendarDayMetrics(date,result,rows){
 return units.map(unit=>{
  const products=result.filter(r=>r.unit===unit)
  if(!products.length)return null
  const days=products.map(r=>r.byDay.find(d=>d.date===date))
  const records=products.map(r=>rows.find(x=>same(x,r))?.actual?.[date])
  return {unit,products:products.length,
   finalTarget:sum(days.map(d=>d?.finish??null)),cutTarget:sum(days.map(d=>d?.cut??d?.cutSuggested??null)),cutProvisional:days.some(d=>d&&d.cut==null&&d.cutSuggested!=null),
   finalActual:sum(records.map(r=>quantity(r?.finish))),cutActual:sum(records.map(r=>quantity(r?.cut)))}
 }).filter(Boolean)
}
export function planningCalendarGrid(start,calendar,extra,rows,result,actualReports,today){
 const dates=monthDates(start),month=dates[0]?.slice(0,7).replace('/','-')
 if(!month)return []
 const first=sabaWeekday(month,1)
 if(first===null)return []
 const blanks=(first+1)%7,grid=Array.from({length:blanks},(_,i)=>({key:'before-'+i,blank:true}))
 for(const date of dates){
  const n=Number(date.slice(-2)),week=sabaWeekday(month,n),official=isOfficialHoliday(month,n),weekly=isSabaClosedDay(month,n),company=extra.includes(date)
  const metrics=calendarDayMetrics(date,result,rows)
  const count=metrics.reduce((a,m)=>a+m.cutActual.known,0)
  const expected=result.filter(r=>(r.byDay.find(d=>d.date===date)?.cut??r.byDay.find(d=>d.date===date)?.cutSuggested??0)>0)
  const knownExpected=expected.filter(r=>quantity(rows.find(x=>same(x,r))?.actual?.[date]?.cut)!==null).length
  const stageCount=actualReports.filter(r=>r.date===date).length
  const closure=[official?'تعطیل رسمی':'',weekly?'تعطیل هفتگی':'',company?'تعطیل شرکت':''].filter(Boolean).join(' · ')
  const scheduled=calendar.days.includes(date),past=date<=today
  const status=expected.length&&knownExpected===expected.length?'complete':count||stageCount?'partial':past?'unknown':'future'
  grid.push({key:date,blank:false,date,n,week,closure,official,weekly,company,scheduled,past,today:date===today,knownCalendar:officialCalendarKnown(month),count,expected:expected.length,knownExpected,stageCount,status,metrics})
 }
 while(grid.length%7)grid.push({key:'after-'+grid.length,blank:true})
 return grid
}
