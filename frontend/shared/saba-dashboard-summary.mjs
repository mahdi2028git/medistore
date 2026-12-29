import {observedHalfMeans,capacityBusinessStage} from './saba-observed-daily-capacity.mjs'

// Verified final-equivalent receipts are authoritative for actual output.
// Keep the planning model's intermediate-stage classification unchanged.
export function dashboardReceiptStage(workshop,center,final,unit){
 if(final===1&&unit==='ست')return 'set'
 if(final===1&&unit==='عدد')return 'finished'
 return capacityBusinessStage(workshop,center,final,unit)
}
export function recordedDashboardStages(ranges,month=null){
 const groups=new Map()
 for(const row of ranges??[]){
  if(!['cut','set','finished'].includes(row.stage))continue
  for(const d of row.days??[]){
   if(month&&d.date.slice(0,7)!==month)continue
   if(!Number.isFinite(d.quantity)||d.quantity<0)continue
   const key=row.stage+'|'+row.unit
   if(!groups.has(key))groups.set(key,{stage:row.stage,unit:row.unit,byDay:new Map(),codes:new Set()})
   const g=groups.get(key)
   g.byDay.set(d.date,(g.byDay.get(d.date)??0)+d.quantity)
   g.codes.add(row.code)
  }
 }
 return [...groups.values()].map(({stage,unit,byDay,codes})=>{
  const days=[...byDay].sort(([a],[b])=>a.localeCompare(b)).map(([date,quantity])=>({date,quantity}))
  const total=days.reduce((n,d)=>n+d.quantity,0)
  return {stage,unit,total,days,recordedDays:days.length,productCount:codes.size,first:days[0]?.date??null,last:days.at(-1)?.date??null}
 }).sort((a,b)=>a.stage.localeCompare(b.stage)||a.unit.localeCompare(b.unit))
}
export function capacityDashboardRows(ranges,targets,month,recordedRanges=ranges){
 return ['ست','عدد'].map(unit=>{
  const stage=unit==='ست'?'set':'finished'
  const selected=ranges.filter(r=>r.unit===unit&&r.stage===stage)
  const recorded=recordedRanges.filter(r=>r.unit===unit&&r.stage===stage)
  const targetsForUnit=targets.filter(t=>t.unit===unit)
  const codes=new Set(targetsForUnit.map(t=>t.code))
  const dayTotals=new Map(),historical=new Map(),matched=new Map()
  for(const row of selected)for(const d of row.days){
   if(d.date.slice(0,7)>=month)continue
   historical.set(d.date,(historical.get(d.date)||0)+d.quantity)
  }
  for(const row of recorded)for(const d of row.days){
   if(d.date.slice(0,7)!==month)continue
   dayTotals.set(d.date,(dayTotals.get(d.date)||0)+d.quantity)
   if(codes.has(row.code))matched.set(d.date,(matched.get(d.date)||0)+d.quantity)
  }
  const total=m=>m.size?[...m.values()].reduce((a,b)=>a+b,0):null
  return {unit,actual:total(dayTotals),actualDays:dayTotals.size,matchedActual:total(matched),target:targetsForUnit.length?targetsForUnit.reduce((s,r)=>s+r.quantity,0):null,targetProducts:codes.size,historyDays:historical.size,...observedHalfMeans([...historical.values()])}
 })
}

export function recordedDashboardProducts(ranges,names,month){
 return (ranges??[]).filter(r=>['cut','set','finished','intermediate'].includes(r.stage)).flatMap(r=>{
  const days=(r.days??[]).filter(d=>(!month||d.date.slice(0,7)===month)&&Number.isFinite(d.quantity)&&d.quantity>=0)
  if(!days.length)return []
  return [{code:r.code,name:names.get(String(r.code))||String(r.code),stage:r.stage,unit:r.unit,total:days.reduce((s,d)=>s+d.quantity,0),recordedDays:days.length}]
 }).sort((a,b)=>a.stage.localeCompare(b.stage)||a.unit.localeCompare(b.unit)||b.total-a.total||String(a.code).localeCompare(String(b.code)))
}
