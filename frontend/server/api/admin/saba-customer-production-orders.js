import {requireCatalogAdmin} from '../../utils/catalog-admin'
import {mappedCustomerDemand} from '../../utils/saba-customer-commercial-mapping.mjs'
import {manualCapacityOverride} from '../../../shared/saba-customer-production-order.mjs'
import {insertCommercialDemandSql,approveCustomerOrderSql,rejectCustomerOrderSql,commercialDemandArgs,insertReviewAuditSql,reviewAuditArgs} from '../../utils/saba-customer-commercial-review.mjs'
import {solar,tehranToday} from '../../../shared/saba-survey.mjs'
const fail=(statusCode,statusMessage)=>{throw createError({statusCode,statusMessage})}
const keyPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
export default defineEventHandler(async event=>{
 setHeader(event,'Referrer-Policy','no-referrer')
 const method=getMethod(event);if(!['GET','POST'].includes(method))fail(405,'درخواست نامعتبر.')
 await requireCatalogAdmin(event,method==='POST')
 const db=event.context.cloudflare?.env?.DB;if(!db)fail(503,'اطلاعات در دسترس نیست.')
 if(method==='GET'){
  const q=getQuery(event),status=q.status??'pending'
  if(!['pending','approved','rejected'].includes(status))fail(400,'وضعیت نامعتبر.')
  const before=Number(q.before??Number.MAX_SAFE_INTEGER)
  if(!Number.isSafeInteger(before)||before<=0)fail(400,'صفحه نامعتبر.')
  const {results}=await db.prepare("SELECT request_id,received,received_date,status,revision,payload FROM saba_customer_order_requests_v1 WHERE status=? AND received<=? ORDER BY received DESC,request_id LIMIT 100").bind(status,before).all()
  const demand=new Map()
  if(status==='approved'){
   // Only the already-authorized page of approved requests; no pending customer data in demand.
   const ids=results.map(r=>r.request_id)
   for(let i=0;i<ids.length;i+=40){
    const chunk=ids.slice(i,i+40)
    const matching=await db.prepare("SELECT request_id,line_number,shop,product_code,product_name,unit,quantity,due_date,urgent FROM saba_commercial_demand_v1 WHERE request_id IN ("+chunk.map(()=>'?').join(',')+") ORDER BY request_id,line_number").bind(...chunk).all()
    for(const l of matching.results??[]){
     if(!demand.has(l.request_id))demand.set(l.request_id,[])
     demand.get(l.request_id).push({line:l.line_number,shop:String(l.shop),code:l.product_code,name:l.product_name,unit:l.unit,quantity:l.quantity,dueDate:l.due_date,urgent:l.urgent===1})
    }
   }
  }
  return {requests:results.map(r=>({id:r.request_id,received:r.received,receivedDate:r.received_date,status:r.status,revision:r.revision,request:JSON.parse(r.payload),demand:status==='approved'?(demand.get(r.request_id)??[]):null}))}
 }
 const body=await readBody(event)
 if(typeof body?.id!=='string'||!keyPattern.test(body.id)||!['approved','rejected'].includes(body.status)||!Number.isSafeInteger(body.revision)||body.revision<1||JSON.stringify(body).length>2048)fail(400,'درخواست بررسی نامعتبر است.')
 const r=await db.prepare("SELECT request_id,status,revision,payload FROM saba_customer_order_requests_v1 WHERE request_id=?").bind(body.id).first()
 if(!r||r.status!=='pending'||r.revision!==body.revision)fail(409,'سفارش قبلاً تغییر کرده؛ دوباره بارگیری کنید.')
 const now=Math.floor(Date.now()/1000)
 if(body.status==='rejected'){
  const rejection=await db.batch([db.prepare(insertReviewAuditSql).bind(...reviewAuditArgs(body.id,body.revision,now,'rejected',{type:'manager-rejection'})),db.prepare(rejectCustomerOrderSql).bind(body.id,body.revision)])
  if(rejection.some(x=>x.meta?.changes!==1))fail(409,'سفارش قبلاً تغییر کرده.')
  return {ok:true,id:body.id,status:'rejected',revision:body.revision+1}
 }
 const override=manualCapacityOverride(body);if(!override)fail(409,'ظرفیت و موجودی آزاد هنوز تأیید خودکار نشده‌اند؛ بررسی مدیر و دلیل تأیید لازم است.')
 const today=tehranToday(),due=typeof body.confirmedDueDate==='string'?solar(body.confirmedDueDate):null
 if(!due||due<today||typeof body.urgent!=='boolean')fail(400,'موعد مورد تأیید بازرگانی لازم است.')
 const request=JSON.parse(r.payload),lines=await mappedCustomerDemand(db,request,due,today,body.urgent)
 if(!lines)fail(409,'محصول یا مشخصات سفارشی نیازمند تطبیق با کالای تولیدی است؛ درخواست همچنان در انتظار بررسی است.')
 const queries=lines.map(l=>db.prepare(insertCommercialDemandSql).bind(...commercialDemandArgs(body.id,l,now,body.revision)))
 queries.push(db.prepare(insertReviewAuditSql).bind(...reviewAuditArgs(body.id,body.revision,now,'approved',override)))
 queries.push(db.prepare(approveCustomerOrderSql).bind(body.id,body.revision))
 let result;try{result=await db.batch(queries)}catch{fail(409,'تأیید سفارش و ثبت تقاضای بازرگانی انجام نشد؛ دوباره بررسی کنید.')}
 if(result.some(x=>x.meta?.changes!==1))fail(409,'سفارش قبلاً تغییر کرده؛ دوباره بارگیری کنید.')
 // Commercial demand only: no inventory, payment, promise of shipment, actual
 // production, or active plan mutation. Manager revision is a later workflow.
 return {ok:true,id:body.id,status:'approved',revision:body.revision+1,confirmedDueDate:due,commercialLines:lines.length,demand:lines.map(({line,shop,code,name,unit,quantity,dueDate,urgent})=>({line,shop,code,name,unit,quantity,dueDate,urgent})),capacityStatus:'unknown-manual-override'}
})
