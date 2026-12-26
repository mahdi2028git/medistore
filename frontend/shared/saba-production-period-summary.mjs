const units=['عدد','ست']
const sum=values=>{const known=values.filter(x=>x!==null&&x!==undefined&&Number.isFinite(x));return {total:known.length?known.reduce((a,b)=>a+b,0):null,known:known.length,complete:known.length>0&&known.length===values.length}}
const cutTarget=d=>d.cut??d.cutSuggested??null
export const eventKey=(code,unit,date)=>[String(code),unit,date].join('|')
export function finalReceiptMap(events=[]){const out=new Map(),seen=new Set();for(const e of events){if(e.final_equivalent!==1||!['عدد','ست'].includes(e.display_unit)||!Number.isSafeInteger(e.receipt_quantity)||e.receipt_quantity<0||typeof e.event_id!=='string'||seen.has(e.event_id))continue;seen.add(e.event_id);const k=eventKey(e.product_code,e.display_unit,e.receipt_date);out.set(k,(out.get(k)??0)+e.receipt_quantity)}return out}
export function googleApprovedMap(reports=[]){const out=new Map();for(const r of reports){if(r.source!=='google'||r.status!=='approved')continue;for(const x of r.rows??[]){if(!['عدد','ست'].includes(x.unit)||!Number.isSafeInteger(x.quantity)||x.quantity<0)continue;const k=eventKey(x.code,x.unit,r.date);out.set(k,(out.get(k)??0)+x.quantity)}}return out}
// Reconcile only the same day, SKU, unit and stage. A higher-priority
// source may describe the same physical output; never sum competing sources.
const sourcePriority={history:4,website:3,inbox:2,google:1,manual:0}
export function preferredProductionRows(rows=[]){
 const groups=new Map()
 for(const r of rows){
  const k=eventKey(r.code??'',r.unit,r.date)+'|'+(r.businessStage||r.stage||'')
  const priority=sourcePriority[r.sourceKind??r.source]??-1
  const g=groups.get(k)
  if(!g||priority>g.priority)groups.set(k,{priority,rows:[r]})
  else if(priority===g.priority)g.rows.push(r)
 }
 return [...groups.values()].flatMap(g=>g.rows)
}
export function finalProductionEvents(receipts=[],actual=[],reports=[],manualRows=[]){
 const valid=x=>x.code&&units.includes(x.unit)&&typeof x.date==='string'&&Number.isSafeInteger(x.quantity)&&x.quantity>=0
 const events=[],seen=new Set()
 const add=x=>{if(valid(x))events.push({...x,stage:'finished',businessStage:'finished'})}
 for(const r of receipts){
  if(r.final_equivalent!==1||typeof r.event_id!=='string'||seen.has(r.event_id))continue
  seen.add(r.event_id);add({date:r.receipt_date,code:r.product_code,name:r.product_name,unit:r.display_unit,quantity:r.receipt_quantity,center:r.center_code,sourceKind:'history',source:'رسید نهایی تولید'})
 }
 for(const r of actual)if(r.recordType==='packing-approval')add({...r,sourceKind:'website',source:'تأیید نهایی سایت'})
 for(const r of reports){
  if(r.status!=='approved')continue
  if((r.source==='google'&&r.kind==='packing')||(r.source==='inbox'&&r.native===true)){
   for(const x of r.rows??[]){if(r.source==='inbox'&&x.stage!=='pack')continue;add({...x,date:r.date,sourceKind:r.source,source:r.source==='google'?'گوگل تأییدشده':'گزارش تأییدشده سایت'})}
  }
 }
 for(const r of manualRows)for(const [date,x] of Object.entries(r.actual??{}))if(x.finishVerified===true&&x.finish!==null&&x.finish!==''&&x.finish!==undefined){
  const normal=typeof x.finish==='string'?x.finish.trim().replace(/[۰-۹٠-٩]/g,d=>String('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(d)%10)):null
  const q=typeof x.finish==='number'?x.finish:normal&&/^\d+$/.test(normal)?Number(normal):null
  add({date,code:r.code,name:r.name,unit:r.unit,quantity:q,sourceKind:'manual',source:'ثبت تأییدشده سرپرست'})
 }
 return preferredProductionRows(events)
}
export function finalProductionEventMap(events=[]){
 const out=new Map()
 for(const e of events){const k=eventKey(e.code,e.unit,e.date);out.set(k,(out.get(k)??0)+e.quantity)}
 return out
}
export function stagePeriodMetrics(result,from,to,asOf,stage='cut',actualMap=null){
 return units.map(unit=>{
  const rows=result.filter(r=>r.unit===unit)
  if(!rows.length)return null
  const days=rows.flatMap(r=>r.byDay.filter(d=>d.date>=from&&d.date<=to).map(d=>({...d,code:r.code,unit:r.unit})))
  const goal=d=>stage==='cut'?cutTarget(d):d.finish??null
  const actualCount=d=>stage==='cut'?d.actualCut:actualMap?actualMap.get(eventKey(d.code,d.unit,d.date))??null:d.actualFinish
  const elapsed=asOf?days.filter(d=>d.date<=asOf):[]
  const offPlan=asOf?rows.flatMap(r=>(r.offPlanActual??[]).filter(d=>d.date>=from&&d.date<=to&&d.date<=asOf).map(d=>({...d,code:r.code,unit:r.unit}))).map(actualCount).filter(v=>v!==null&&v!==undefined):[]
  const target=sum(days.map(goal)),targetElapsed=sum(elapsed.map(goal)),actual=sum([...elapsed.map(actualCount),...offPlan])
  const provisional=rows.some(r=>r.demand?.netConfirmed===false)||(stage==='cut'&&days.some(d=>d.cut==null&&d.cutSuggested!=null)),complete=targetElapsed.complete&&actual.complete
  return {unit,target,targetElapsed,actual,provisional,elapsedDays:new Set(elapsed.map(d=>d.date)).size,complete,
   variance:complete?actual.total-targetElapsed.total:null,
   remaining:complete&&target.complete?Math.max(0,target.total-actual.total):null}
 }).filter(Boolean)
}
export function periodBounds(dates,selected,today){
 if(!dates.length)return null
 const first=dates[0],last=dates.at(-1),monthAsOf=today<first?null:today>last?last:today
 const date=dates.includes(selected)?selected:first,decade=Math.min(3,Math.ceil(Number(date.slice(-2))/10)),from=dates.find(d=>Math.ceil(Number(d.slice(-2))/10)===decade),to=dates.filter(d=>Math.min(3,Math.ceil(Number(d.slice(-2))/10))===decade).at(-1)
 return {first,last,monthAsOf,decade,decadeFrom:from,decadeTo:to,decadeAsOf:monthAsOf&&monthAsOf>=from?(monthAsOf>to?to:monthAsOf):null}
}

export function intermediatePeriodMetrics(receipts=[],reports=[],from,to,asOf,historyMode=false){
 if(!asOf)return []
 const prior=receipts.filter(e=>e.center_code==='1011'&&e.final_equivalent===0&&e.receipt_date>=from&&e.receipt_date<=to&&e.receipt_date<=asOf&&Number.isFinite(e.receipt_quantity)&&e.receipt_quantity>=0)
 const site=reports.filter(r=>r.source==='website'&&r.kind==='stage'&&r.status==='registered'&&r.date>=from&&r.date<=to&&r.date<=asOf).flatMap(r=>(r.rows??[]).filter(x=>['12','32'].includes(x.station)&&Number.isSafeInteger(x.quantity)&&x.quantity>=0))
 const source=historyMode&&prior.length?'رسید مرحله میانی تولید':'ثبت مرحله میانی سایت',values=historyMode&&prior.length?prior.map(e=>({unit:e.source_unit,quantity:e.receipt_quantity})):site
 const result=[]
 for(const unit of new Set(values.map(x=>x.unit))){if(!unit)continue;const amounts=values.filter(x=>x.unit===unit).map(x=>x.quantity);result.push({unit,target:{total:null,complete:false,known:0},targetElapsed:{total:null,complete:false,known:0},actual:{total:amounts.reduce((a,b)=>a+b,0),known:amounts.length,complete:false},provisional:false,complete:false,variance:null,remaining:null,source})}
 return result
}

export function periodProductProgress(result,events,from,to,asOf){
 if(!asOf)return []
 const grouped=new Map(),actualMap=new Map()
 for(const e of events){if(e.date<from||e.date>to||e.date>asOf||!['عدد','ست'].includes(e.unit)||!Number.isSafeInteger(e.quantity)||e.quantity<0||!e.code)continue
  const key=eventKey(e.code,e.unit,e.date);actualMap.set(key,(actualMap.get(key)??0)+e.quantity)
  const product=String(e.code)+'|'+e.unit,g=grouped.get(product)||{code:String(e.code),name:e.name||String(e.code),unit:e.unit,actual:0,sources:new Set()}
  g.actual+=e.quantity;if(e.source)g.sources.add(e.source);grouped.set(product,g)
 }
 return [...grouped.values()].map(g=>{const r=result.find(x=>String(x.code)===g.code&&x.unit===g.unit),m=r?stagePeriodMetrics([r],from,to,asOf,'finished',actualMap)[0]:null;return {...g,sources:[...g.sources],target:m?.target.complete?m.target.total:null,remaining:m?.remaining??null,targetKnown:!!m?.target.complete,provisional:!!m?.provisional,complete:!!m?.actual.complete}}).sort((a,b)=>a.name.localeCompare(b.name,'fa'))
}

function actualStageRows(records,stage,from,to,asOf){
 if(!asOf)return []
 const rows=(records??[]).filter(r=>(r.businessStage||r.stage)===stage&&r.date>=from&&r.date<=to&&r.date<=asOf&&['recorded','registered','approved'].includes(r.status)&&Number.isFinite(r.quantity)&&r.quantity>=0&&(stage!=='cut'||['عدد','قطعه','برش'].includes(r.unit)))
 // Prefer recorded receipts on overlap, but preserve independent site reports.
 return preferredProductionRows(rows)
}
export function actualOnlyStageMetrics(records,stage,from,to,asOf){
 const accepted=actualStageRows(records,stage,from,to,asOf),groups=new Map()
 for(const r of accepted){if(!groups.has(r.unit))groups.set(r.unit,[]);groups.get(r.unit).push(r.quantity)}
 const missing=()=>({total:null,known:0,complete:false})
 return [...groups].map(([unit,amounts])=>({unit,target:missing(),targetElapsed:missing(),actual:{total:amounts.reduce((sum,n)=>sum+n,0),known:amounts.length,complete:false},provisional:false,complete:false,variance:null,remaining:null}))
}

export function actualOnlyStageProducts(records,stage,from,to,asOf){
 const groups=new Map()
 for(const r of actualStageRows(records,stage,from,to,asOf)){
  const key=String(r.code)+'|'+r.unit
  const g=groups.get(key)||{code:String(r.code),name:r.name||String(r.code),unit:r.unit,quantity:0}
  g.quantity+=r.quantity;groups.set(key,g)
 }
 return [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'fa'))
}
