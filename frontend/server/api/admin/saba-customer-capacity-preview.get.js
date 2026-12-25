import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {mappedCustomerDemand} from '../../utils/saba-customer-commercial-mapping.mjs'
import {selectedBomIsVerified} from '../../utils/saba-commercial-bom-verification.mjs'
import {jointCapacityToPromise,validatePlanningContext,contextsIndependent} from '../../../shared/saba-commercial-capacity.mjs'
import {solar,tehranToday,monthDates} from '../../../shared/saba-survey.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
const keyPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
export default defineEventHandler(async event=>{
 setHeader(event,'Referrer-Policy','no-referrer');await requireCatalogAdmin(event)
 const q=getQuery(event),today=tehranToday(),due=typeof q.due==='string'?solar(q.due):null,revision=Number(q.revision)
 if(typeof q.id!=='string'||!keyPattern.test(q.id)||!Number.isSafeInteger(revision)||revision<1||!due||due<today||!['0','1'].includes(q.urgent))fail(400,'درخواست پیش‌بررسی معتبر نیست.')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات در دسترس نیست.')
 const row=await db.prepare("SELECT request_id,status,revision,payload FROM saba_customer_order_requests_v1 WHERE request_id=?").bind(q.id).first()
 if(!row||row.status!=='pending'||row.revision!==revision)fail(409,'سفارش قبلاً تغییر کرده؛ دوباره بارگیری کنید.')
 const request=JSON.parse(row.payload),mapped=await mappedCustomerDemand(db,request,due,today,q.urgent==='1')
 const month=due.slice(0,7),last=monthDates(month+'/01').at(-1)
 if(!mapped||!last)return {id:q.id,revision,due,month,unknown:true,reason:'mapping-unresolved',fullCartFeasible:null,earliestFeasibleDate:null,shops:[],lines:request.lines.map((l,i)=>({line:i+1,name:l.name,unit:l.unit,requested:l.quantity,maxAcceptable:null,earliestFeasibleDate:null}))}
 const lines=mapped.map(l=>({...l,id:q.id+':'+l.line,confirmed:false}))
 const shops=[...new Set(lines.map(l=>l.shop))]
 const unknown=reason=>({id:q.id,revision,due,month,shops,unknown:true,reason,fullCartFeasible:null,earliestFeasibleDate:null,lines:lines.map(l=>({line:l.line,shop:l.shop,code:l.code,name:l.name,unit:l.unit,requested:l.quantity,maxAcceptable:null,earliestFeasibleDate:null}))})
 if(lines.length>12)return unknown('scope-too-large-for-preview')
 let bom;try{const b=await db.prepare('SELECT payload FROM saba_operator_bom_snapshot WHERE id=1').first();bom=JSON.parse(b?.payload||'null')}catch{return unknown('verified-context-or-cart-required')}
 const contexts=[]
 for(const shop of shops){
  let state;try{state=await db.prepare('SELECT revision,context,assignments FROM saba_commercial_plan_state_v1 WHERE shop=? AND month=?').bind(shop,month).first()}catch{return unknown('verified-context-or-cart-required')}
  if(!state)return unknown('verified-context-or-cart-required')
  let context,previousAssignments;try{context=JSON.parse(state.context);previousAssignments=JSON.parse(state.assignments)}catch{return unknown('verified-context-or-cart-required')}
  if(!Array.isArray(previousAssignments)||!validatePlanningContext(context,{shop,asOf:today})||!selectedBomIsVerified(context,bom))return unknown('verified-context-or-cart-required')
  const {results}=await db.prepare("SELECT request_id,line_number,product_code,product_name,unit,quantity,due_date,urgent FROM saba_commercial_demand_v1 WHERE shop=? AND due_date<=? ORDER BY due_date LIMIT 151").bind(shop,last).all()
  if(!results||results.length>150)return unknown('scope-too-large-for-preview')
  const orders=results.map(r=>({id:r.request_id+':'+r.line_number,shop,code:r.product_code,name:r.product_name,unit:r.unit,quantity:r.quantity,dueDate:r.due_date,urgent:r.urgent===1,confirmed:true}))
  contexts.push({shop,month,asOf:today,context,orders,previousAssignments})
 }
 if(!contextsIndependent(contexts.map(x=>x.context)))return unknown('cross-workshop-shared-resources-unresolved')
 const previews=contexts.map(x=>jointCapacityToPromise(x,lines.filter(l=>l.shop===x.shop)))
 if(previews.some(x=>x.unknown))return unknown(previews.find(x=>x.unknown).reason)
 const earliest=previews.every(x=>x.earliestFeasibleDate)?previews.map(x=>x.earliestFeasibleDate).sort().at(-1):null
 return {id:q.id,revision,due,month,shops,unknown:false,fullCartFeasible:previews.every(x=>x.fullCartFeasible),earliestFeasibleDate:earliest,method:'conservative-joint-cart',decisions:contexts.map((x,i)=>({shop:x.shop,requested:previews[i].requestedDecision,accepted:previews[i].acceptedDecision})),lines:lines.map(l=>{const p=previews.flatMap(x=>x.lines).find(x=>x.id===l.id);return {line:l.line,shop:l.shop,code:l.code,name:l.name,unit:l.unit,requested:l.quantity,maxAcceptable:p.maxAcceptable,earliestFeasibleDate:p.earliestFeasibleDate,acceptedSubsetCompletionDate:p.acceptedSubsetCompletionDate}})}
})
