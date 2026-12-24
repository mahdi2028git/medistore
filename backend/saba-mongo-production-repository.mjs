import {createHash} from 'node:crypto'
import {solar,tehranToday} from '../frontend/shared/saba-survey.mjs'
import {officialCalendarKnown,isSabaPlanningClosedDay} from '../frontend/shared/saba-period.mjs'
const company='saba'
const units=new Set(['عدد','ست','قطعه','برش','متر'])
const allowedStages=new Set(['cut','intermediate','set','finished','other'])
const actors=a=>a&&a.company===company&&a.role==='admin'&&typeof a.id==='string'&&Array.isArray(a.workshops)
const text=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max
function scope(actor,workshop,date){
 if(!actors(actor)||!['1','2'].includes(workshop)||!actor.workshops.includes(workshop)||typeof date!=='string'||solar(date)!==date)throw Error('forbidden_or_invalid_scope')
}
function revision(v){if(!Number.isSafeInteger(v)||v<0||v>=1000000)throw Error('invalid_revision')}
function lines(input,report=false){
 if(!Array.isArray(input)||!input.length||input.length>150)throw Error('invalid_lines')
 const seen=new Set()
 return input.map(r=>{
  if(!text(r?.code,32)||!units.has(r.unit)||!allowedStages.has(r.stage)||!Number.isFinite(r.quantity)||r.quantity<(report?0:1)||r.quantity>1000000||(!report&&!Number.isSafeInteger(r.quantity)))throw Error('invalid_line')
  const k=[r.code,r.stage,r.unit].join('|')
  if(seen.has(k))throw Error('duplicate_line')
  seen.add(k);return {code:r.code,unit:r.unit,stage:r.stage,quantity:r.quantity}
 })
}
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
const orderId=(shop,date)=>[company,'intended',shop,date].join(':')
const reportId=(shop,source,sourceId)=>[company,'report',shop,source,sourceId].join(':')
// Isolated repository prototype. Inject a securely established Mongo database.
// Actor comes ONLY from trusted server authentication, never from browser payload.
// The caller additionally validates actual Persian calendar dates, closure policy,
// and current authoritative product catalogue before calling saveIntendedOrder.
export function createProductionRepository(db,actor,clock=()=>new Date().toISOString(),policy={}){
 const today=()=>tehranToday(new Date(clock()))
 function workingOrderDate(workshop,date){const m=date.slice(0,7).replace('/','-');if(date<today()||!officialCalendarKnown(m)||isSabaPlanningClosedDay(m,Number(date.slice(-2)))||typeof policy.isOpen!=='function'||!policy.isOpen(workshop,date))throw Error('closed_or_past_order_date')}
 function validateLines(items,workshop,report=false){const check=report?policy.canReportLine:policy.canOrderLine;if(typeof check!=='function'||items.some(line=>!check(workshop,line)))throw Error('invalid_catalogue_scope')}
 const orders=db.collection('production_orders'),reports=db.collection('production_reports')
 async function getIntendedOrder(workshop,date){scope(actor,workshop,date);return orders.findOne({_id:orderId(workshop,date),company,workshop,date})}
 async function saveIntendedOrder(workshop,date,input,expectedRevision){
  scope(actor,workshop,date);workingOrderDate(workshop,date);revision(expectedRevision);const items=lines(input);validateLines(items,workshop);const id=orderId(workshop,date),now=clock()
  const prior=await getIntendedOrder(workshop,date)
  if((prior?.revision??0)!==expectedRevision||prior?.status==='cancelled')return null
  const doc={_id:id,company,workshop,date,kind:'intended',status:'planned',revision:expectedRevision+1,lines:items,createdAt:prior?.createdAt??now,updatedAt:now,updatedBy:actor.id}
  if(!prior){try{await orders.insertOne(doc);return doc}catch(e){if(e?.code===11000)return null;throw e}}
  const result=await orders.replaceOne({_id:id,company,workshop,date,revision:expectedRevision,status:'planned'},doc)
  return result.matchedCount===1?doc:null
 }
 async function cancelIntendedOrder(workshop,date,expectedRevision){
  scope(actor,workshop,date);workingOrderDate(workshop,date);revision(expectedRevision)
  const result=await orders.updateOne({_id:orderId(workshop,date),company,workshop,date,revision:expectedRevision,status:'planned'},{$set:{status:'cancelled',updatedAt:clock(),updatedBy:actor.id},$inc:{revision:1}})
  return result.matchedCount===1
 }
 async function createPendingReport(workshop,date,{source,sourceId,rows}){
  scope(actor,workshop,date);if(date>today())throw Error('future_actual_report');if(!['website','google','manual','import'].includes(source)||!text(sourceId,128))throw Error('invalid_source')
  const items=lines(rows,true);validateLines(items,workshop,true);const id=reportId(workshop,source,sourceId),contentHash=hash({date,items}),now=clock()
  const prior=await reports.findOne({_id:id,company,workshop})
  if(prior)return prior.contentHash===contentHash?prior:null
  const doc={_id:id,company,workshop,date,source,sourceId,contentHash,status:'pending',revision:1,rows:items,createdAt:now,createdBy:actor.id}
  try{await reports.insertOne(doc);return doc}catch(e){if(e?.code!==11000)throw e;const duplicate=await reports.findOne({_id:id,company,workshop});return duplicate?.contentHash===contentHash?duplicate:null}
 }
 async function reviewPendingReport(workshop,date,{source,sourceId,expectedRevision,status}){
  scope(actor,workshop,date);revision(expectedRevision);if(!['approved','rejected'].includes(status)||!['website','google','manual','import'].includes(source)||!text(sourceId,128))throw Error('invalid_review')
  const result=await reports.updateOne({_id:reportId(workshop,source,sourceId),company,workshop,date,revision:expectedRevision,status:'pending'},{$set:{status,reviewedAt:clock(),reviewedBy:actor.id},$inc:{revision:1}})
  return result.matchedCount===1
 }
 return {getIntendedOrder,saveIntendedOrder,cancelIntendedOrder,createPendingReport,reviewPendingReport}
}
