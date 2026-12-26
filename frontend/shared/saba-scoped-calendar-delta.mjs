// Scope-filtered receipt deltas are incremental only beyond the base snapshot's source cutoff.
export function augmentScopedCalendar(snapshot,scope,deltas,monthCounts){
 const allowed=new Set(scope.allowed),rows=new Map(snapshot.rows.map(r=>[r.workshop+'|'+r.date,{...r,actualTotals:r.actualTotals.map(t=>({...t}))}]))
 let asOf=snapshot.asOf
 for(const d of deltas){if(!allowed.has(d.workshop)||typeof d.sourceAsOf!=='string'||d.sourceAsOf<=snapshot.asOf||!Number.isFinite(d.quantity)||d.quantity<0||!d.date||!d.unit)continue
  const key=d.workshop+'|'+d.date;if(!rows.has(key))rows.set(key,{date:d.date,workshop:d.workshop,orderedModels:null,actualTotals:[]})
  const r=rows.get(key),t=r.actualTotals.find(x=>x.stage===d.stage&&x.unit===d.unit);if(t)t.quantity+=d.quantity;else r.actualTotals.push({stage:d.stage,unit:d.unit,quantity:d.quantity});if(d.sourceAsOf>asOf)asOf=d.sourceAsOf
 }
 const months=new Map(snapshot.months.map(r=>[r.workshop+'|'+r.month,r]))
 for(const m of monthCounts)if(allowed.has(m.workshop)&&Number.isSafeInteger(m.producedModels)&&m.producedModels>=0)months.set(m.workshop+'|'+m.month,m)
 return {asOf,rows:[...rows.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.workshop.localeCompare(b.workshop)),months:[...months.values()]}
}
