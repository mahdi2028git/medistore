// Read-only, disabled by default. This module has no Mongo credential, no writer, and
// no public route. The authorized backend must supply a Mongo Db (native driver or
// a private service binding). D1 remains authoritative until a separate cutover.
const KINDS=Object.freeze({
 orders:{collection:'production_orders',fields:['orderId','orderNumber','fiscalPeriod','requestedQuantity']},
 receipts:{collection:'production_receipts',fields:['orderId','orderNumber','fiscalPeriod','receiptHeaderId','receiptItemId','receiptNumber','warehouse','receiptQuantity','finalEquivalent']}
})
const COMMON=['_id','schemaVersion','recordRole','workshop','date','sourceAsOf','productCode','productName','sourceUnit','displayUnit','centerCode','stage']
const roleSet=new Set(['operational_projection','evidence_only'])
const text=(v,max=128)=>typeof v==='string'&&v.length>0&&v.length<=max
const quantity=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0
const workshopOK=v=>v==='1'||v==='2'
const monthOK=v=>typeof v==='string'&&/^1[34]\d{2}\/(0[1-9]|1[0-2])$/.test(v)
function dateOK(v){
 if(typeof v!=='string'||!/^1[34]\d{2}\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])$/.test(v))return false
 const m=Number(v.slice(5,7)),d=Number(v.slice(8,10))
 return d<=(m<=6?31:30)
}
const identifier=v=>text(v,128)&&/^saba:[0-9]{4}:[12]:[0-9]+(?::[0-9]+)*$/.test(v)
const digits=v=>text(v,32)&&/^\d+$/.test(v)
function model(kind){const spec=KINDS[kind];if(!Object.hasOwn(KINDS,kind)||!spec)throw Error('Unsupported read model');return spec}
function fields(kind){return [...COMMON,...model(kind).fields]}
function scopeOf(kind,scope){
 model(kind)
 if(!scope||!workshopOK(scope.workshop)||!monthOK(scope.month))throw Error('Invalid scoped month')
 if(scope.role!==undefined&&!roleSet.has(scope.role))throw Error('Invalid record role')
 const limit=scope.limit??50
 if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid page size')
 const base={workshop:scope.workshop,month:scope.month,role:scope.role??'operational_projection',limit}
 if(scope.cursor!==undefined&&scope.cursor!==null){
  if(!dateOK(scope.cursor.date)||!scope.cursor.date.startsWith(base.month+'/')||!identifier(scope.cursor.id))throw Error('Invalid page cursor')
  base.cursor={date:scope.cursor.date,id:scope.cursor.id}
 }
 return base
}
function rowOf(kind,doc,scope){
 const fs=fields(kind),row=Object.fromEntries(fs.map(k=>[k,doc?.[k]??null]))
 const operational=row.recordRole==='operational_projection',asOfOK=row.sourceAsOf===null?!operational:dateOK(row.sourceAsOf)&&row.date<=row.sourceAsOf,displayOK=row.displayUnit===null?!operational:text(row.displayUnit,40),stageOK=row.stage===null?!operational:text(row.stage,100)
 if(row.schemaVersion!==1||!roleSet.has(row.recordRole)||!workshopOK(row.workshop)||!dateOK(row.date)||!asOfOK||!identifier(row._id)||!digits(row.productCode)||!text(row.productName,300)||!text(row.sourceUnit,40)||!displayOK||!digits(row.centerCode)||!stageOK||!digits(row.orderId)||!digits(row.orderNumber)||!(row.fiscalPeriod===1||row.fiscalPeriod===2))throw Error('Invalid projected document')
 if(scope&&(row.workshop!==scope.workshop||row.recordRole!==scope.role||!row.date.startsWith(scope.month+'/')))throw Error('Out-of-scope projected document')
 const year=row.date.slice(0,4)
 if(kind==='orders'){
  if(row._id!==`saba:${year}:${row.fiscalPeriod}:${row.orderId}`||!quantity(row.requestedQuantity))throw Error('Invalid order identity')
 }else{
  if(!digits(row.receiptHeaderId)||!digits(row.receiptItemId)||!digits(row.receiptNumber)||row._id!==`saba:${year}:${row.fiscalPeriod}:${row.receiptHeaderId}:${row.receiptItemId}`||!quantity(row.receiptQuantity)||!text(row.warehouse,200)||!(row.finalEquivalent===0||row.finalEquivalent===1)||row.recordRole==='evidence_only'&&row.finalEquivalent!==0)throw Error('Invalid receipt identity')
 }
 return row
}
const after=(a,b)=>a.date>b.date||a.date===b.date&&a._id>b._id
// A future explicit, reviewed cutover PR must add live mode; currently even a
// mistyped "mongo" or "live" value cannot switch the source.
export function sabaMongoReadMode(env){return env?.SABA_MONGO_READ_MODE==='shadow'?'shadow':'off'}
export async function listSabaMongoPage(db,kind,input){
 const s=scopeOf(kind,input),spec=model(kind)
 const query={workshop:s.workshop,recordRole:s.role,date:{$gte:s.month+'/01',$lte:s.month+'/31'}}
 if(s.cursor)query.$or=[{date:{$gt:s.cursor.date}},{date:s.cursor.date,_id:{$gt:s.cursor.id}}]
 const projection=Object.fromEntries(fields(kind).map(k=>[k,1]))
 const rows=await db.collection(spec.collection).find(query,{projection,maxTimeMS:3000}).sort({date:1,_id:1}).limit(s.limit+1).toArray()
 if(!Array.isArray(rows)||rows.length>s.limit+1)throw Error('Invalid page response')
 const parsed=rows.map(r=>rowOf(kind,r,s))
 let last=s.cursor?{date:s.cursor.date,_id:s.cursor.id}:null;const seen=new Set()
 for(const row of parsed){
  if(seen.has(row._id)||last&&!after(row,last))throw Error('Non-monotonic page')
  seen.add(row._id);last=row
 }
 const hasMore=parsed.length>s.limit,items=parsed.slice(0,s.limit),tail=items.at(-1)
 return {items,hasMore,nextCursor:hasMore&&tail?{date:tail.date,id:tail._id}:null}
}
// All grouping happens at Mongo, not a Worker JS loop over historical receipts.
// Only confirmed operational final-equivalent records contribute; held evidence
// never becomes production or stock. The caller must pass the authenticated shop.
export async function dailySabaMongoReceiptTotals(db,input){
 const s=scopeOf('receipts',{...input,role:'operational_projection',limit:31})
 if(!digits(input.productCode)||!text(input.displayUnit,40)||input.cursor!=null)throw Error('Invalid receipt aggregate scope')
 const pipeline=[
  {$match:{workshop:s.workshop,recordRole:s.role,schemaVersion:1,finalEquivalent:1,productCode:input.productCode,displayUnit:input.displayUnit,date:{$gte:s.month+'/01',$lte:s.month+'/31'},receiptQuantity:{$type:'number',$gte:0},$expr:{$lte:['$date','$sourceAsOf']}}},
  {$group:{_id:'$date',quantity:{$sum:'$receiptQuantity'},count:{$sum:1},sourceAsOf:{$max:'$sourceAsOf'}}},
  {$sort:{_id:1}},{$limit:32}]
 const raw=await db.collection(KINDS.receipts.collection).aggregate(pipeline,{maxTimeMS:3000}).toArray()
 if(!Array.isArray(raw)||raw.length>31)throw Error('Invalid aggregate response')
 let prior='';return raw.map(x=>{
  if(!dateOK(x._id)||!x._id.startsWith(s.month+'/')||x._id<=prior||!quantity(x.quantity)||!Number.isInteger(x.count)||x.count<1||!dateOK(x.sourceAsOf)||x.sourceAsOf<x._id)throw Error('Invalid daily total')
  prior=x._id;return {date:x._id,quantity:x.quantity,count:x.count,sourceAsOf:x.sourceAsOf}
 })
}
// Shadow compares only an explicitly scoped bounded page. The response has
// counts, never private records or connection error details.
export function compareSabaMongoPage(kind,scope,expected,actual){
 const s=scopeOf(kind,scope)
 if(!Array.isArray(expected?.items)||!Array.isArray(actual?.items)||expected.items.length>s.limit||actual.items.length>s.limit||typeof expected.hasMore!=='boolean'||typeof actual.hasMore!=='boolean')throw Error('Invalid shadow pages')
 const make=items=>{
  const m=new Map();for(const x of items){const row=rowOf(kind,x,s);if(m.has(row._id))throw Error('Duplicate shadow identity');m.set(row._id,JSON.stringify(row))}return m
 }
 const left=make(expected.items),right=make(actual.items),missing=[...left.keys()].filter(k=>!right.has(k)).length,extra=[...right.keys()].filter(k=>!left.has(k)).length,changed=[...left.keys()].filter(k=>right.has(k)&&left.get(k)!==right.get(k)).length
 const cursorMatch=Boolean(expected.hasMore)===Boolean(actual.hasMore)&&JSON.stringify(expected.nextCursor??null)===JSON.stringify(actual.nextCursor??null)
 return {matched:missing===0&&extra===0&&changed===0&&cursorMatch,expected:left.size,actual:right.size,missing,extra,changed,cursorMatch}
}
export async function runSabaMongoShadow({env,db,kind,scope,expected}){
 if(sabaMongoReadMode(env)!=='shadow')return {mode:'off'}
 try{if(!db)return {mode:'shadow',matched:false,reason:'unavailable'};const actual=await listSabaMongoPage(db,kind,scope);return {mode:'shadow',...compareSabaMongoPage(kind,scope,expected,actual)}}
 catch{return {mode:'shadow',matched:false,reason:'unavailable_or_invalid'}}
}
// Offline/preflight only: bounded canonical ID/field digest for the approved
// snapshot. Never run this against the full dataset in a public request.
export async function sabaMigrationManifest(kind,documents){
 model(kind);if(!Array.isArray(documents)||documents.length>5000)throw Error('Manifest requires a bounded approved snapshot')
 const ids=new Set(),rows=documents.map(d=>rowOf(kind,d))
 for(const row of rows){if(ids.has(row._id))throw Error('Duplicate manifest identity');ids.add(row._id)}
 rows.sort((a,b)=>a._id<b._id?-1:a._id>b._id?1:0)
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows)))
 const hash=Array.from(new Uint8Array(digest),a=>a.toString(16).padStart(2,'0')).join('')
 const counts={operational_projection:0,evidence_only:0}
 for(const row of rows)counts[row.recordRole]++
 return {schemaVersion:1,kind,count:rows.length,counts,sha256:hash}
}
