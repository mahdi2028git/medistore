import {observedHalfMeans} from './saba-observed-daily-capacity.mjs'
export function capacityDashboardRows(ranges,targets,month){
 return ['ست','عدد'].map(unit=>{
  const selected=ranges.filter(r=>r.unit===unit&&r.stage===(unit==='ست'?'set':'finished'))
  const targetsForUnit=targets.filter(t=>t.unit===unit)
  const codes=new Set(targetsForUnit.map(t=>t.code))
  const dayTotals=new Map(),historical=new Map(),matched=new Map()
  for(const row of selected)for(const d of row.days){
   const past=d.date.slice(0,7)<month, current=d.date.slice(0,7)===month
   if(!past&&!current)continue
   const dest=past?historical:dayTotals
   dest.set(d.date,(dest.get(d.date)||0)+d.quantity)
   if(current&&codes.has(row.code))matched.set(d.date,(matched.get(d.date)||0)+d.quantity)
  }
  const total=m=>m.size?[...m.values()].reduce((a,b)=>a+b,0):null
  return {unit,actual:total(dayTotals),actualDays:dayTotals.size,matchedActual:total(matched),target:targetsForUnit.length?targetsForUnit.reduce((s,r)=>s+r.quantity,0):null,targetProducts:codes.size,historyDays:historical.size,...observedHalfMeans([...historical.values()])}
 })
}
