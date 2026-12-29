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
  const k=[r.code,r.unit,stage].join('|');if(!confirmed.has(k))confirmed.set(k,{...base,sources:new Map(),evidence:new Set(),mismatch:false})
  const g=confirmed.get(k);g.sources.set(r.source,(g.sources.get(r.source)??0)+r.quantity)
  if(r.source==='history'){g.evidence.add(r.registrationEvidence==='order'?'order':'receipt');g.mismatch||=r.registrationMismatch===true}
 }
 const actual=[]
 for(const {sources,evidence,mismatch,...row} of confirmed.values()){
  const source=sources.has('history')?'history':sources.size===1?sources.keys().next().value:null
  if(!source){partial=true;actual.push({...row,quantity:null,review:true});continue}
  actual.push({...row,quantity:sources.get(source),...(source==='history'?{registrationEvidence:evidence.size===2?'mixed':evidence.has('order')?'order':'receipt',...(mismatch?{registrationMismatch:true}:{})}:{})})
 }
 const compare=(a,b)=>a.stage.localeCompare(b.stage)||a.name.localeCompare(b.name,'fa')||a.code.localeCompare(b.code)
 return {actual:actual.sort(compare),pending:pending.sort(compare),partial}
}

// Paper imports are evidence only, even after transcription is checked. The
// effective transcription/owner edit may correct a date or quantity; raw text,
// image references, and materials never leave this selected-day endpoint.
export function paperPendingRows(records,date,shop,normalizeDate){
 const pending=[],ids=new Set();let partial=false
 for(const r of records??[]){
  if(normalizeDate(r.date)!==date||String(r.shop)!==shop)continue
  if(!r.id||ids.has(r.id)||!['checked','pending'].includes(r.status)){partial=true;continue}ids.add(r.id)
  let rows;try{rows=typeof r.rows==='string'?JSON.parse(r.rows):r.rows;if(!Array.isArray(rows)||rows.length>40)throw Error()}catch{partial=true;continue}
  for(const x of rows){const stage=x.stage??r.stage,quantity=typeof x.quantity==='number'&&Number.isFinite(x.quantity)&&x.quantity>=0?x.quantity:null
   const name=String(x.name||x.nameRaw||x.code||'کالا نامشخص').slice(0,250),code=String(x.code??x.codeRaw??'').slice(0,32),unit=String(x.unit??x.unitRaw??'').slice(0,30)
   pending.push({name,code,quantity,unit,shop,stage:stage==='cut'?'cut':stage==='work'?'intermediate':stage==='pack'?'packing':'other',status:r.status==='checked'?'paperChecked':'paperPending'})
  }
 }
 return {pending,partial}
}
