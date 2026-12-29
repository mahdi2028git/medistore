// Production originally documented on paper is independent of accounting registration.
// Metadata is emitted only after the owner has reviewed the original form. Never
// turn a missing/stale source into an authorised stock movement or approval.
const whole=v=>Number.isSafeInteger(v)&&v>0&&v<=1000000
const qty=v=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=10000000
const code=v=>typeof v==='string'&&/^[0-9A-Za-z_-]{1,32}$/.test(v)
const validStatus=new Set(['registered','missing','review'])
export function paperRegistration(p,record={}){
 const meta=p?.siteDailyProduction
 const exactMatch=record.registered_match===1||record.registered_match===true
 const aggregate=p?.reconciliation?.status==='aggregate-receipt-matched'
 const active=typeof record.active_as_of==='string'?record.active_as_of:null
 const actual=Array.isArray(meta?.rows)&&meta.version===1&&meta.approval==='owner-requested'&&meta.productionDate===p.date&&meta.workshop===p.shop
 const rows=(Array.isArray(p?.rows)?p.rows:[]).map((x,i)=>{
  const facts=actual?meta.rows.filter(z=>z?.row===i):[]
  const f=facts.length===1?facts[0]:null
  const confirmed=!!(f?.confirmed===true&&code(x.code)&&f.code===x.code&&qty(x.quantity)&&f.quantity===x.quantity&&p.date&&['1','2'].includes(p.shop))
  let status='review'
  if(exactMatch||aggregate)status='registered'
  else if(confirmed&&f?.sourceStatus==='receipt'&&f.receiptRef?.number&&whole(f.receiptRef.total))status='registered'
  else if(confirmed&&f?.sourceStatus==='missing'&&active&&meta.sourceAsOf===active)status='missing'
  else if(p.calculatedConsumption?.postedInSepidar===false&&active==='1405/10/08')status='missing'
  return {confirmed,status}
 })
 const kinds=new Set(rows.map(r=>r.status))
 return {rows,dailyConfirmed:rows.some(r=>r.confirmed),sepidarStatus:kinds.size===1?[...kinds][0]:'review'}
}
export const paperStatusLabel={registered:'در سپیدار هم ثبت شده',missing:'در سپیدار ثبت نشده',review:'وضعیت سپیدار نیازمند بررسی'}
const stageFor=(p,r)=>p.operationOnly||r.operationOnly?'other':p.stage==='cut'?'cut':p.stage==='pack'?'finished':p.stage==='work'?'intermediate':'other'
const groupKey=r=>[r.shop,r.code,r.unit,r.stage].join('|')
export function paperDailyProduction(records,date,shop,normalizeDate,activeAsOf,existing=[]){
 const actual=[],pendingRecords=[],group=new Map(),existingByKey=new Map(existing.map(r=>[groupKey(r),r]));let partial=false
 for(const raw of records??[]){
  let p;try{p=JSON.parse(raw.effective_payload)}catch{pendingRecords.push(raw);partial=true;continue}
  if(normalizeDate(p.date)!==date||String(p.shop)!==shop||!Array.isArray(p.rows)){pendingRecords.push(raw);continue}
  if(p.duplicateEvidence?.countAgain===false)continue
  const reviewed=paperRegistration(p,{active_as_of:activeAsOf})
  const left=[]
  for(const [i,x] of p.rows.entries()){
   const info=reviewed.rows[i]
   if(!info?.confirmed){left.push(x);continue}
   const r={shop,code:x.code,name:String(x.nameRaw||x.code).slice(0,250),unit:x.unit??x.unitRaw,quantity:x.quantity,stage:stageFor(p,x),sepidarStatus:info.status,registrationEvidence:'paper'}
   if(!r.unit||!validStatus.has(r.sepidarStatus)){left.push(x);partial=true;continue}
   const k=groupKey(r),g=group.get(k)
   if(g){g.quantity+=r.quantity;if(g.sepidarStatus!==r.sepidarStatus)g.sepidarStatus='review'}
   else group.set(k,r)
  }
  if(left.length)pendingRecords.push({...raw,rows:JSON.stringify(left)})
 }
 for(const [k,r] of group){
  const found=existingByKey.get(k)
  if(found){if(found.quantity!==r.quantity)partial=true;continue} // one physical production, never add conflicting sources
  actual.push(r)
 }
 return {actual,pendingRecords,partial}
}
