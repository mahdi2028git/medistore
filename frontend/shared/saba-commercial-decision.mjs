// Decision evidence is derived only from tracked, warehouse-scoped inputs.
// Quantities in different physical units are never added.
export function commercialDecisionEvidence(plan,ids=null){
 if(!plan?.ready||!Array.isArray(plan.requirements)||plan.requirementsIncomplete)return {known:false,reason:'requirement-trace-unavailable',materials:[],stages:[],resources:[],workdays:null,scheduledDays:null}
 const include=id=>ids===null||ids.includes(id)
 const totals=new Map()
 for(const r of plan.requirements.filter(r=>include(r.purpose))){
  const k=[r.warehouse,r.code,r.unit,r.stage].join('|'),v=totals.get(k)||{warehouse:r.warehouse,code:r.code,name:r.name,unit:r.unit,stage:r.stage,gross:0,stockUsed:0,net:0,known:true}
  v.gross+=r.gross
  if(r.known){v.stockUsed+=r.stockUsed;v.net+=r.net}else v.known=false
  totals.set(k,v)
 }
 const rows=[...totals.values()].map(r=>r.known?r:{...r,stockUsed:null,net:null})
 const assignments=(plan.assignments||[]).filter(a=>include(a.purpose)),resources=new Map()
 for(const a of assignments){
  const k=a.resource+'|'+a.stage,v=resources.get(k)||{resource:a.resource,stage:a.stage,days:new Set(),crewByDay:new Map(),missingCrew:false,products:new Map()}
  v.days.add(a.date)
  const p=a.code+'|'+a.unit,x=v.products.get(p)||{code:a.code,name:a.name,unit:a.unit,quantity:0};x.quantity+=a.quantity;v.products.set(p,x)
  if(Number.isSafeInteger(a.workerDailyRate)&&a.workerDailyRate>0)v.crewByDay.set(a.date,(v.crewByDay.get(a.date)||0)+Math.ceil(a.quantity/a.workerDailyRate))
  else v.missingCrew=true
  resources.set(k,v)
 }
 const days=[...new Set(assignments.map(a=>a.date))].sort(),last=days.at(-1)||null
 return {known:true,finishable:plan.finishable===true,materials:rows.filter(r=>r.stage==='ورودی بدون مسیر ساخت'),stages:rows.filter(r=>r.stage!=='ورودی بدون مسیر ساخت'),resources:[...resources.values()].map(r=>({resource:r.resource,stage:r.stage,resourceDays:r.days.size,first:[...r.days].sort()[0],last:[...r.days].sort().at(-1),crewRequired:r.missingCrew?null:Math.max(...r.crewByDay.values()),products:[...r.products.values()]})),workdays:last?(plan.calendar?.all||[]).filter(d=>d>plan.asOf&&d<=last).length:0,scheduledDays:days.length,last,shortages:(plan.shortages||[]).filter(s=>include(s.purpose)),unallocated:(plan.unallocated||[]).filter(s=>include(s.purpose))}
}
