import {lost} from './saba-pack.mjs'
import {digits,solar,surveyPlan,monthDates,weekDates,isSabaHoliday} from './saba-survey.mjs'
export function report(data,catalog){
 const jobs=data.jobs.filter(j=>j.steps.length||j.days.length||j.calendarOK)
 const plan=surveyPlan({...data,jobs})
 return catalog.filter(g=>[1,2].includes(g.shop)).flatMap(g=>{
  const matches=data.jobs.filter(j=>j.shop===String(g.shop)&&digits(j.code).trim()===String(g.code)&&j.unit===g.basis)
  return (matches.length?matches:[null]).map(j=>{
   const p=plan.rows[jobs.indexOf(j)]
   const actual=(j?.actual||[]).filter(a=>Number.isInteger(a.good)&&a.good>=0&&solar(a.date)).sort((a,b)=>a.date.localeCompare(b.date))
   const sample=actual.filter(a=>a.comparable&&!j.logs.some(l=>l.date===a.date&&lost(l)>0))
   const rates=sample.map(a=>a.good)
   const range=rates.length>=2?[Math.min(...rates),Math.max(...rates)]:null
   const monthly=range&&p?.withPower?range.map(n=>Math.min(n,p.ceiling)*p.days):null
   return {g,j,p,actual,sample,range,monthly,reason:jobs.includes(j)?plan.reason:null,
    mean:rates.length?rates.reduce((a,b)=>a+b,0)/rates.length:null}
  })
 })
}
export function delivery(row,start,end,requested,costs,anchor){
 const qty=Number(digits(requested)),from=solar(start),to=solar(end)
 if(!/^\d+$/.test(digits(requested).trim())||!Number.isSafeInteger(qty)||qty<1||qty>1000000)return {}
 const values=costs.map(c=>/^\d{1,12}$/.test(digits(c))?Number(digits(c)):null)
 const unit=values.includes(null)?null:values.reduce((a,b)=>a+b,0)
 const result={unit,total:unit!==null&&Number.isSafeInteger(unit*qty)?unit*qty:null}
 const rate=row?.p?.withPower?.daily
 const calendar=[...new Set([...monthDates(anchor),...weekDates(anchor)])].sort()
 if(rate==null||!from||!to||to<from||!calendar.includes(from)||!calendar.includes(to))return result
 const calendarDays=row.j.days.filter(d=>d>=from&&!isSabaHoliday(d)&&calendar.includes(d)).sort()
 const days=calendarDays.filter(d=>d<=to)
 const limit=days.length*rate
 const needed=rate?Math.ceil(qty/rate):null
 return {...result,needed,finish:needed?calendarDays[needed-1]??null:null,limit,possible:limit>=qty,available:Math.min(qty,limit),shortfall:Math.max(0,qty-limit)}
}