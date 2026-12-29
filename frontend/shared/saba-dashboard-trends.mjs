import {solar} from './saba-survey.mjs'
import {monthDays} from './saba-period.mjs'
import {isPlanningHoliday} from './saba-order-plan.mjs'
const stages=new Set(['cut','set','finished','intermediate'])
const fmtDay=(month,n)=>month+'/'+String(n).padStart(2,'0')
function extremes(rows){
 const valid=rows.filter(r=>Number.isFinite(r.quantity)&&!r.inProgress)
 if(!valid.length)return {high:null,low:null}
 const extreme=fn=>{const quantity=fn(...valid.map(r=>r.quantity));return {quantity,periods:valid.filter(r=>r.quantity===quantity).map(r=>r.period)}}
 return {high:extreme(Math.max),low:extreme(Math.min)}
}
// Reported outage is workshop/day context only. Multiple submissions can
// describe the same interruption; never sum their minutes or assign causality.
export function approvedOutageContext(rows,today){
 const result=new Map()
 for(const r of rows??[]){
  if(typeof r.date!=='string'||solar(r.date)!==r.date||r.date>today||!Number.isSafeInteger(r.minutes)||r.minutes<0||r.minutes>1440)continue
  const old=result.get(r.date)??{reports:0,maximumMinutes:0};old.reports++;old.maximumMinutes=Math.max(old.maximumMinutes,r.minutes);result.set(r.date,old)
 }
 return result
}
export function dashboardTrendSeries(ranges,names,month,today,outages=[]){
 const groups=new Map(),context=approvedOutageContext(outages,today),todayMonth=today.slice(0,7)
 for(const r of ranges??[]){
  if(!stages.has(r.stage)||typeof r.unit!=='string'||!r.unit)continue
  const key=r.stage+'|'+r.unit
  for(const d of r.days??[]){
   if(typeof d.date!=='string'||solar(d.date)!==d.date||d.date>today||!Number.isFinite(d.quantity)||d.quantity<0)continue
   if(!groups.has(key))groups.set(key,{stage:r.stage,unit:r.unit,days:new Map(),months:new Map()})
   const g=groups.get(key),m=d.date.slice(0,7),code=String(r.code)
   if(!g.months.has(m))g.months.set(m,{quantity:0,days:new Set(),products:new Map()})
   const mr=g.months.get(m);mr.quantity+=d.quantity;mr.days.add(d.date);mr.products.set(code,(mr.products.get(code)??0)+d.quantity)
   if(m!==month)continue
   if(!g.days.has(d.date))g.days.set(d.date,{quantity:0,products:new Map()})
   const dr=g.days.get(d.date);dr.quantity+=d.quantity;dr.products.set(code,(dr.products.get(code)??0)+d.quantity)
  }
 }
 return [...groups.values()].map(g=>{
  const n=monthDays(month.replace('/','-')),last=month===todayMonth?Math.min(n,Number(today.slice(-2))):n
  const daily=Array.from({length:last},(_,i)=>{
   const period=fmtDay(month,i+1),d=g.days.get(period),o=context.get(period)
   const top=d?[...d.products].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]:null
   return {period,quantity:d?.quantity??null,recordedDays:d?1:0,productCount:d?.products.size??null,topProduct:top?{name:names.get(top[0])||top[0],quantity:top[1]}:null,calendarClosed:isPlanningHoliday(period),outage:o??null}
  })
  const monthly=[...g.months].sort(([a],[b])=>a.localeCompare(b)).map(([period,m])=>{const top=[...m.products].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];return {period,quantity:m.quantity,recordedDays:m.days.size,productCount:m.products.size,topProduct:top?{name:names.get(top[0])||top[0],quantity:top[1]}:null,inProgress:period===todayMonth,outageReportedDays:[...context.keys()].filter(d=>d.slice(0,7)===period).length,outagePositiveDays:[...context].filter(([d,o])=>d.slice(0,7)===period&&o.maximumMinutes>0).length}})
  return {stage:g.stage,unit:g.unit,daily,monthly,dailyExtremes:extremes(daily),monthlyExtremes:extremes(monthly)}
 }).sort((a,b)=>a.stage.localeCompare(b.stage)||a.unit.localeCompare(b.unit))
}
// Keep gaps distinct from zero and all series aligned on the same recorded months.
export function alignTrendMonths(rows,months,today){
 const by=new Map(rows.map(r=>[r.period,r]))
 return [...new Set(months)].sort().map(period=>by.get(period)??{period,quantity:null,recordedDays:0,productCount:null,inProgress:period===today.slice(0,7)})
}
