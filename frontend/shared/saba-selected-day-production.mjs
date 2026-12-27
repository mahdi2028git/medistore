// Exact date and workshop, stage and unit keep intermediate and final counts separate.
// Confirmed history wins; if there is no receipt and approved sources disagree,
// show an explicit unresolved row instead of summing potentially duplicate output.
export function selectedDayProduction(rows,date,shop){
 const confirmed=new Map(),pending=[],seen=new Set();let partial=false
 for(const r of rows??[]){
  if(r.date!==date||String(r.workshop)!==shop)continue
  if(!r.id||seen.has(r.id)||!r.code||!r.unit||typeof r.quantity!=='number'||!Number.isFinite(r.quantity)||r.quantity<0){partial=true;continue}seen.add(r.id)
  const stage=r.stage==='finished'&&r.businessStage==='intermediate'?'packing':r.stage
  const base={code:r.code,name:r.name||r.code,unit:r.unit,stage,shop,quantity:r.quantity}
  if(['pending','registered','unknown'].includes(r.status)){pending.push({...base,status:r.status});continue}
  if(r.status!=='recorded'&&r.status!=='approved')continue
  const k=[r.code,r.unit,stage].join('|');if(!confirmed.has(k))confirmed.set(k,{...base,sources:new Map()})
  const g=confirmed.get(k);g.sources.set(r.source,(g.sources.get(r.source)??0)+r.quantity)
 }
 const actual=[]
 for(const {sources,...row} of confirmed.values()){
  const source=sources.has('history')?'history':sources.size===1?sources.keys().next().value:null
  if(!source){partial=true;actual.push({...row,quantity:null,review:true});continue}
  actual.push({...row,quantity:sources.get(source)})
 }
 const compare=(a,b)=>a.stage.localeCompare(b.stage)||a.name.localeCompare(b.name,'fa')||a.code.localeCompare(b.code)
 return {actual:actual.sort(compare),pending:pending.sort(compare),partial}
}
